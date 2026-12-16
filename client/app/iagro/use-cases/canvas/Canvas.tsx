//* @type Component
//* @context Canvas
//* @utility Main farm scene with tiled terrain, connected pens and three exterior houses.

import type { LoadingSnapshot } from "./core/loadingContext";
import { lazy, Suspense, useEffect, useMemo, useState, type Ref } from "react";
import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import EditorScene from "./scene/EditorScene";
import CanvasViewport, { type CanvasViewControls } from "./core/CanvasViewport";
import { applyScenarioControls, type ControlId } from "./data/scenarioControls";
import { useScenarioControls } from "./state/scenarioControlsStore";
import { useStages } from "./state/stagesStore";
import { useStageRuntime } from "./state/useStageRuntime";
import { applyStageEntities } from "./scene/simulation/stageRuntime";
import { DEFAULT_LOADING, SCENE_LOADING_LABEL } from "./core/loadingPolicy";
import type { ConnectivityView } from "./scene/SystemConnectivity";
import { useFarmControls, ventilationMode, ventilationReadings } from "@/iagro/use-cases/dashboard/data/farmControls";

const ScenarioEditor = lazy(() => import("./ui/ScenarioEditor"));

export default function Canvas({ presentation = false, background = false, showDiagnostics = !presentation, controlProfile = "general", connectivityView, cameraLocked = false, viewControlsRef, inlineLoading, storySimulation = false, storyId, storyStepId, loadingAccent, onLoadingProgress, onLoadingComplete, onLoadingFinishing, onSkyGradient, onFrameRendered, measureUnscaled }: { presentation?: boolean; background?: boolean; showDiagnostics?: boolean; controlProfile?: ControlId; connectivityView?: ConnectivityView; cameraLocked?: boolean; viewControlsRef?: Ref<CanvasViewControls>; inlineLoading?: boolean; storySimulation?: boolean; storyId?: string; storyStepId?: string; loadingAccent?: string; onLoadingProgress?: (snapshot: LoadingSnapshot) => void; onLoadingComplete?: () => void; onLoadingFinishing?: () => void; onSkyGradient?: (colors: string[]) => void; onFrameRendered?: (canvas: HTMLCanvasElement) => void; measureUnscaled?: boolean }) {
   const editing = useEditorStore(s => s.editing);
   const source = useEditorStore(s => s.db.scenarios.find(p => p.id === "main-3")!);
   const database = useScenarioControls(s => s.database);
   const cameraMode = useFarmControls(state => state.cameraMode);
   const runtime = useStageRuntime(database.profiles[controlProfile], controlProfile);
   const fanRunning = useFarmControls(state => {
      if (!state.ventilation) return null;
      const { automaticRunning } = ventilationReadings((storyId ?? controlProfile) === "air-quality", runtime.stage?.ventilation, state.coolingSeconds);
      const mode = ventilationMode(state.ventilation, automaticRunning);
      return mode === "manual" || mode === "automatic";
   });
   const entityCarried = useStages(s => controlProfile === "entities" && s.active.scenario === "entities" && s.entityCarried);
   const profile = { ...runtime.profile, infrared: entityCarried ? "off" as const : cameraMode ?? runtime.profile.infrared };
   const entityStageKey = runtime.stage?.scene
      ? JSON.stringify([!!runtime.stage.supplyRoutine, !!runtime.stage.stormRoutine, !!runtime.stage.entityRoutine, runtime.stage.airQualityShot, runtime.stage.birdIds, runtime.stage.ventilation,
         runtime.stage.ventilation ? runtime.elapsed >= runtime.stage.ventilation.automaticAfterSeconds : false,
         runtime.stage.events.filter(event => event.kind === "entity" && event.at <= runtime.elapsed)])
      : "";
   const scene = useMemo(() => {
      if (!presentation) return source;
      const configured = applyStageEntities(applyScenarioControls(source, { ...database, profiles: { ...database.profiles, [controlProfile]: profile } }, controlProfile), runtime.profiles, runtime.stage, runtime.elapsed);
      // Start the showcase as soon as its resources are ready.
      const objects = fanRunning === null ? configured.objects : configured.objects.map(object =>
         object.object === "fan" || (object.object === "enclosure" && object.variant === "wall-fan")
            ? { ...object, animation: fanRunning ? "high" as const : "off" as const } : object);
      return { ...configured, objects, loading: { ...(configured.loading ?? DEFAULT_LOADING), enabled: false, points: false, showScreen: true } };
      // Reuse terrain and placement inputs across dialogue and animation-only stage changes.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [source, presentation, controlProfile, runtime.profiles, fanRunning, entityStageKey, profile.hour, profile.weather, profile.windMode, profile.fog,
      profile.infrared, profile.scanSpeed, profile.scanDuration, profile.cameraMotion]);
   const [loaded, setLoaded] = useState(false);
   useEffect(() => {
      const loads = [useEditorStore.getState().load()];
      if (presentation) loads.push(useScenarioControls.getState().load(), useStages.getState().load());
      let cancelled = false;
      void Promise.allSettled(loads).then(() => { if (!cancelled) setLoaded(true); });
      return () => { cancelled = true; };
   }, [presentation]);
   useEffect(() => {
      if (presentation && useStages.getState().active.scenario !== controlProfile) useStages.getState().activate(controlProfile);
   }, [presentation, controlProfile]);
   if (!loaded) return inlineLoading ? null : <div role="status" className="flex h-full items-center justify-center text-sm text-slate-300">{SCENE_LOADING_LABEL}</div>;
   if (editing && !presentation) return <Suspense fallback={<p role="status">Cargando editor…</p>}><ScenarioEditor /></Suspense>;
   const cameraScope = presentation ? [storyId, controlProfile, storyStepId].join(":") : undefined;
   return <CanvasViewport cameraScope={cameraScope} initialZoomPercent={presentation ? 43 : undefined} background={background} restoreAutomaticCamera={cameraLocked} inlineLoading={inlineLoading} loadingLabel={presentation && !inlineLoading ? SCENE_LOADING_LABEL : undefined} loadingAccent={loadingAccent} onLoadingProgress={onLoadingProgress} loadingScene={scene} showDiagnostics={showDiagnostics} viewControlsRef={viewControlsRef} onLoadingComplete={onLoadingComplete} onLoadingFinishing={onLoadingFinishing} onFrameRendered={onFrameRendered} measureUnscaled={measureUnscaled}><EditorScene key="farm-scene" scene={scene} automaticCamera={!presentation || cameraLocked} cameraScope={cameraScope} simulation={presentation && (storySimulation || !!runtime.stage?.scene)} connectivityView={presentation ? connectivityView : undefined} hourTransitionSeconds={presentation ? profile.hourTransitionSeconds : 0} celestialBodies={presentation && profile.celestialBodies} celestialOpacity={profile.celestialOpacity} onSkyGradient={onSkyGradient} /></CanvasViewport>;
}
