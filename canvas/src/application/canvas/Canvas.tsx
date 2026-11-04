//* @type Component
//* @context Canvas
//* @utility Main farm scene with tiled terrain, connected pens and three exterior houses.

import type { LoadingSnapshot } from "./core/loadingContext";
import { useEffect, useMemo, useState, type Ref } from "react";
import { useEditorStore } from "@/zustand/editor/editor.store";
import EditorScene from "./scene/EditorScene";
import ScenarioEditor from "./ui/ScenarioEditor";
import CanvasViewport, { type CanvasViewControls } from "./core/CanvasViewport";
import { applyScenarioControls, type ControlId } from "./data/scenarioControls";
import { useScenarioControls } from "./state/scenarioControlsStore";
import { useStages } from "./state/stagesStore";
import { useStageRuntime } from "./state/useStageRuntime";
import { applyStageEntities } from "./scene/simulation/stageRuntime";

export default function Canvas({ presentation = false, background = false, showDiagnostics = !presentation, controlProfile = "general", viewControlsRef, inlineLoading, onLoadingProgress, onLoadingComplete, onLoadingFinishing }: { presentation?: boolean; background?: boolean; showDiagnostics?: boolean; controlProfile?: ControlId; viewControlsRef?: Ref<CanvasViewControls>; inlineLoading?: boolean; onLoadingProgress?: (snapshot: LoadingSnapshot) => void; onLoadingComplete?: () => void; onLoadingFinishing?: () => void }) {
   const editing = useEditorStore(s => s.editing);
   const source = useEditorStore(s => s.db.scenarios.find(p => p.id === "main-3")!);
   const database = useScenarioControls(s => s.database);
   const runtime = useStageRuntime(database.profiles[controlProfile], controlProfile);
   const profile = runtime.profile;
   const scene = useMemo(() => presentation ? applyStageEntities(applyScenarioControls(source, { ...database, profiles: { ...database.profiles, [controlProfile]: profile } }, controlProfile), runtime.profiles, runtime.stage, runtime.elapsed) : source, [source, database, controlProfile, presentation, runtime, profile]);
   const [loaded, setLoaded] = useState(false);
   useEffect(() => { void useEditorStore.getState().load().finally(() => setLoaded(true)); }, []);
   useEffect(() => { if (presentation) void useScenarioControls.getState().load(); }, [presentation]);
   useEffect(() => { if (presentation) void useStages.getState().load(); }, [presentation]);
   useEffect(() => {
      if (presentation && useStages.getState().active.scenario !== controlProfile) useStages.getState().activate(controlProfile);
   }, [presentation, controlProfile]);
   if (!loaded) return <div role="status" className="flex h-full items-center justify-center text-sm text-slate-300">Cargando escenario…</div>;
   if (editing && !presentation) return <ScenarioEditor />;
   return <CanvasViewport initialZoomPercent={presentation ? 43 : undefined} background={background} inlineLoading={inlineLoading} onLoadingProgress={onLoadingProgress} loadingScene={scene} showDiagnostics={showDiagnostics} viewControlsRef={viewControlsRef} onLoadingComplete={onLoadingComplete} onLoadingFinishing={onLoadingFinishing}><EditorScene key="farm-scene" scene={scene} simulation={presentation && !!runtime.stage?.scene} hourTransitionSeconds={presentation ? profile.hourTransitionSeconds : 0} celestialBodies={presentation && profile.celestialBodies} celestialOpacity={profile.celestialOpacity} /></CanvasViewport>;
}
