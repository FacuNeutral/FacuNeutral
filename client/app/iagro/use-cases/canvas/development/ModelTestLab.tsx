import { useCanvasDebug, debugEffectEnabled } from "./debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Exclusive model test lab: one model on an up-to-8x8 floor, seven fixed views, plain or shader rendering and a per-model review list (new / checked / bug).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box3, type Group } from "three";
import { useProgress } from "@react-three/drei";
import CanvasViewport from "../core/CanvasViewport";
import TextureTuningControls, { WoodPaletteControls } from "../ui/TextureTuningControls";
import { FanEffectControls, HouseInteriorControls, SensorControls } from "../ui/EditorObjectControls";
import type { SensorSettings } from "../objects/primary/sensor/Sensor.types";
import type { FanEffectSettings } from "../environment/effects/FanAtmosphere";
import { objectTextureGroup } from "../state/terrainTextureTuning";
import TimeOfDayLighting from "../environment/lighting/TimeOfDayLighting";
import SceneEffects from "../environment/effects/SceneEffects";
import Terrain from "../scene/terrain/Terrain";
import { GROUND_TILE_TYPES, type GroundTileType } from "../scene/terrain/terrain.types";
import Rain from "../environment/particles/Rain";
import { sandboxAnimationOptions } from "../ui/SandboxControls";
import { getActiveCanvas } from "../core/canvasCapture";
import { TEST_MODE_LABELS, useCanvasTestSettings, type TestMode } from "../state/canvasTestSettings";
import LabModel from "./lab/LabModel";
import LabCameraRig from "./lab/LabCameraRig";
import LabViewModeEffects, { DARK_BACKGROUND, SOLID_BACKGROUND } from "./lab/LabViewModeEffects";
import LabTestPanel from "./lab/LabTestPanel";
import TestSettingsMenu from "./lab/TestSettingsMenu";
import { LAB_LIGHTING, buildLabPlan, filterLabPlan, type LabPlanFilter, type LabTestStep } from "./lab/testPlans";
import { analyzeRender, finishLabRun, loadLabState, saveLabSnapshot, saveLabState, startLabRun } from "./lab/labTestApi";
import { DEFAULT_LAB_STATE, LAB_MAX_TILES, LAB_MODELS, LAB_VIEWS, labSlot, type LabReview, type LabState } from "./lab/labCatalog";

const GROUND_LABELS: Record<GroundTileType, string> = { grass: "Pasto", dirt: "Tierra", stone: "Piedra", soil: "Cultivo", straw: "Paja" };
const button = "rounded border px-2.5 py-1.5 text-xs font-medium transition-colors";
const idle = "border-neutral-700 text-neutral-300 hover:border-neutral-500";
const active = "border-amber-400 bg-amber-400 text-neutral-950";

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** Optional URL parameters let a headless run open one model and start its tests (see `scripts/model-snapshots.mjs`). */
function readAutoRun() {
   const params = new URLSearchParams(window.location.search);
   const modelId = params.get("labModel"), mode = params.get("labRun");
   if (!modelId || !LAB_MODELS.some((entry) => entry.id === modelId) || (mode !== "light" && mode !== "normal" && mode !== "exhaustive")) return null;
   const list = (name: string) => params.get(name)?.split(",").filter(Boolean);
   return { modelId, mode: mode as "light" | "normal" | "exhaustive", animations: list("labAnimations"), filter: { ids: list("labOnly"), views: list("labViews"), viewModes: list("labViewModes") }, reset: params.get("labReset") === "1" };
}

function Lights({ underside, dark, solid, hour, rainy }: { underside: boolean; dark: boolean; solid: boolean; hour: number; rainy: boolean }) {
   const debug = useCanvasDebug();
   if (!debugEffectEnabled(debug, "lighting")) return <><color attach="background" args={["#7d8b96"]} /><ambientLight intensity={2} /></>;
   if (dark) return <>
      <color attach="background" args={[solid ? SOLID_BACKGROUND : DARK_BACKGROUND]} />
      {/* Neutral white studio light, like Blender's default solid viewport. */}
      <ambientLight color="#ffffff" intensity={1.6} />
      <directionalLight color="#ffffff" position={[5, 8, 6]} intensity={1.4} />
      <directionalLight color="#ffffff" position={[-6, 4, -5]} intensity={0.8} />
      <directionalLight color="#ffffff" position={[0, -6, 0]} intensity={0.5} />
   </>
   if (!underside) return <TimeOfDayLighting hour={hour} weather={rainy ? "rainy" : undefined} />;
   // Plain neutral background and even light from every side: nothing hides the underside.
   return <>
      <color attach="background" args={["#262626"]} />
      <hemisphereLight args={["#ffffff", "#ffffff", 1.6]} />
      <directionalLight position={[4, -8, 5]} intensity={1.6} />
      <directionalLight position={[-5, 6, -4]} intensity={0.8} />
   </>;
}

const autoRun = typeof window === "undefined" ? null : readAutoRun();

export default function ModelTestLab({ onSandbox, onEditor, sectionNavigation = true }: { onSandbox: () => void; onEditor: () => void; sectionNavigation?: boolean }) {
   const [state, setState] = useState<LabState>(() => ({ ...DEFAULT_LAB_STATE, ...(autoRun ? { modelId: autoRun.modelId } : {}) }));
   const [loaded, setLoaded] = useState(false);
   const [stage, setStage] = useState<LabTestStep | null>(null);
   const [running, setRunning] = useState(false);
   const [resultsKey, setResultsKey] = useState(0);
   const { testMode, viewMode: settingsViewMode } = useCanvasTestSettings();
   const [animations, setAnimations] = useState<Record<string, string>>({});
   const [fanEffects, setFanEffects] = useState<Record<string, FanEffectSettings>>({});
   const [sensorSettings, setSensorSettings] = useState<Record<string, SensorSettings>>({});
   const [revision, setRevision] = useState(0);
   const target = useRef<Group>(null);
   useEffect(() => {
      loadLabState().then((saved) => {
         if (saved) setState({ ...saved, ...(autoRun ? { modelId: autoRun.modelId } : {}) });
         setLoaded(saved !== null);
      });
   }, []);
   // Headless runs open a model through the URL; they must not overwrite the saved lab state.
   useEffect(() => {
      if (loaded && !autoRun) void saveLabState(state).catch(() => undefined);
   }, [state, loaded]);

   const model = LAB_MODELS.find((entry) => entry.id === state.modelId)!;
   const slot = useMemo(() => {
      const base = { ...labSlot(model), ...fanEffects[model.id], ...sensorSettings[model.id] };
      const animation = stage?.animation ?? animations[model.id];
      return animation ? { ...base, animation: animation as typeof base.animation } : base;
   }, [model, animations, stage, fanEffects, sensorSettings]);
   const animationOptions = sandboxAnimationOptions({ ...slot, terrain: model.terrain });
   const view = stage?.view ?? state.view;
   const viewMode = stage?.viewMode ?? settingsViewMode;
   const dark = viewMode !== "textured";
   const underside = view === "bottom";
   const hour = stage ? LAB_LIGHTING[stage.lighting].hour : state.hour;
   const rainy = stage ? LAB_LIGHTING[stage.lighting].rain : false;
   const effects = stage ? stage.effects : state.effects;
   const patch = useCallback((change: Partial<LabState>) => setState((current) => ({ ...current, ...change })), []);

   const review = (id: string, value: LabReview) => setState((current) => {
      const reviews = { ...current.reviews };
      if (reviews[id] === value) delete reviews[id]; else reviews[id] = value;
      return { ...current, reviews };
   });

   useEffect(() => {
      const onKey = (event: KeyboardEvent) => {
         if ((event.target as HTMLElement).closest("input, select, textarea")) return;
         const view = LAB_VIEWS.find((entry) => entry.key === event.key);
         if (view) patch({ view: view.id });
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
   }, [patch]);

   const runTests = useCallback(async (mode: Exclude<TestMode, "off">, animationIds?: string[], filter: LabPlanFilter = {}, reset = false) => {
      const options = sandboxAnimationOptions({ ...slot, terrain: model.terrain });
      const chosen = mode === "exhaustive" ? options : options.filter((option) => animationIds?.includes(option.id));
      const plan = filterLabPlan(buildLabPlan(mode, chosen), filter);
      const status = { state: "running", done: 0, total: plan.length };
      (window as unknown as { __labRun?: unknown }).__labRun = status;
      setRunning(true);
      try {
         await startLabRun(model.id, mode, reset);
         for (const [index, step] of plan.entries()) {
            setStage(step);
            await sleep(index === 0 ? 2600 : step.animation ? 900 : 550);
            const canvas = getActiveCanvas();
            if (!canvas) throw new Error("No active canvas");
            // GLB decoding and initial shader compilation can outlast the fixed shot delay.
            const deadline = Date.now() + 60_000;
            const ready = () => !useProgress.getState().active && target.current &&
               !new Box3().setFromObject(target.current).isEmpty() && analyzeRender(canvas).ok;
            while (!ready() && Date.now() < deadline) await sleep(250);
            if (!ready()) throw new Error("The model render is not ready after 60 seconds");
            // Refit after asynchronous geometry has become available.
            setRevision(value => value + 1);
            await sleep(2600);
            // The portrait loads its surface outside Drei. Wait for the UV material
            // and the refitted camera to reach the canvas even on slow GPUs.
            if (model.terrain === "portrait") {
               const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
               while (step.viewMode === "uv" && !target.current?.getObjectByProperty("type", "LineSegments")) {
                  if (Date.now() > deadline + 60_000) throw new Error("Portrait UV overlay did not load");
                  await frame();
               }
               for (let i = 0; i < 4; i++) await frame();
            }
            await saveLabSnapshot(model.id, { id: step.id, group: step.group, subgroup: step.subgroup, label: step.label, status: "pending", dataUrl: canvas.toDataURL("image/png") });
            status.done = index + 1;
            setResultsKey((value) => value + 1);
         }
         await finishLabRun(model.id);
         status.state = "done";
      } catch (error) {
         status.state = `error: ${error instanceof Error ? error.message : String(error)}`;
      } finally {
         setStage(null);
         setRunning(false);
         setResultsKey((value) => value + 1);
      }
   }, [model.id, model.terrain, slot]);

   const started = useRef(false);
   useEffect(() => {
      if (!autoRun || started.current) return;
      started.current = true;
      void runTests(autoRun.mode, autoRun.animations, autoRun.filter, autoRun.reset);
   }, [runTests]);

   const tileType = useCallback(() => state.ground, [state.ground]);
   const order = { undefined: 0, bug: 1, checked: 2 } as const;
   const sorted = [...LAB_MODELS].sort((a, b) => order[`${state.reviews[a.id]}` as keyof typeof order] - order[`${state.reviews[b.id]}` as keyof typeof order]);
   const current = state.reviews[model.id];

   return (
      <div className="relative flex h-full w-full bg-neutral-950 text-neutral-100">
         <aside className="flex h-full w-64 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900">
            <div className="space-y-2 border-b border-neutral-800 p-3">
               <h1 className="text-sm font-semibold">Pruebas de modelos</h1>
               {sectionNavigation && <div className="flex gap-2">
                  <button className={`${button} ${idle}`} onClick={onSandbox}>Sandbox</button>
                  <button className={`${button} ${idle}`} onClick={onEditor}>Editar escenario</button>
               </div>}
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto p-2">
               {sorted.map((entry) => {
                  const status = state.reviews[entry.id];
                  return <li key={entry.id}>
                     <button onClick={() => patch({ modelId: entry.id })} className={`mb-1 flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs ${entry.id === model.id ? "bg-neutral-700" : "hover:bg-neutral-800"}`}>
                        <span>{entry.label}</span>
                        <span className={`shrink-0 rounded px-1.5 text-[10px] font-bold uppercase ${status === "checked" ? "bg-emerald-600" : status === "bug" ? "bg-red-600" : "bg-amber-400 text-neutral-950"}`}>{status === "checked" ? "ok" : status === "bug" ? "bug" : "new"}</span>
                     </button>
                  </li>;
               })}
            </ul>
         </aside>

         <div className="flex h-full min-w-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 bg-neutral-900 p-2">
               <div className="flex flex-wrap gap-1.5">
                  {LAB_VIEWS.map((entry) => <button key={entry.id} onClick={() => patch({ view: entry.id })} className={`${button} ${view === entry.id ? active : idle}`}>{entry.key} · {entry.label}</button>)}
                  <button onClick={() => setRevision((value) => value + 1)} className={`${button} ${idle}`}>Encuadrar</button>
               </div>
               <div className="flex gap-1.5">
                  <button onClick={() => patch({ effects: false })} className={`${button} ${!state.effects ? active : idle}`}>Sin efectos</button>
                  <button onClick={() => patch({ effects: true })} className={`${button} ${state.effects ? active : idle}`}>Con shaders</button>
               </div>
            </div>

            <div className="relative min-h-0 flex-1">
               <LabTestPanel modelId={model.id} modelLabel={model.label} refreshKey={resultsKey} running={running} />
               <CanvasViewport>
                  {(model.terrain === "hologram" || model.terrain === "hologram-departure") && !dark
                     ? <color attach="background" args={["#000000"]} />
                     : <Lights underside={underside} dark={dark} solid={viewMode === "uv"} hour={hour} rainy={rainy} />}
                  {!underside && !dark && !model.terrain && <Terrain tiles={state.tiles} tileType={tileType} relief="flat" gap={0.01} stones={0} />}
                  {rainy && !dark && <Rain tiles={state.tiles} />}
                  <LabModel ref={target} slot={slot} terrain={model.terrain} raining={rainy} />
                  <LabViewModeEffects mode={viewMode} target={target} modelKey={`${model.id}-${state.tiles}`} />
                  <LabCameraRig target={target} view={view} revision={revision} modelKey={`${model.id}-${state.tiles}`} />
                  {effects && !dark && <SceneEffects intensity={0.7} hour={hour} wind={0.5} />}
               </CanvasViewport>
               <TestSettingsMenu />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-neutral-800 bg-neutral-900 p-2 text-xs">
               {slot.object === "none" && (model.terrain === "corral-roof" || model.terrain === "corral-inside" || model.terrain === "corral-rain") && <WoodPaletteControls />}
               {slot.object !== "none" && <details className="min-w-56">
                  <summary className="cursor-pointer">Tono e iluminación del objeto</summary>
                  {slot.object === "house" && <HouseInteriorControls roomId={model.terrain === "house-inside" ? "lab-house-inside" : "lab-model"} />}
                  <TextureTuningControls group={objectTextureGroup(slot.object, slot.variant)} className="w-full cursor-pointer" labelClassName="block text-xs" />
               </details>}
               <strong className="text-sm">{model.label}</strong>
               <button onClick={() => review(model.id, "checked")} className={`${button} ${current === "checked" ? "border-emerald-500 bg-emerald-600" : idle}`}>✔ Checked</button>
               <button onClick={() => review(model.id, "bug")} className={`${button} ${current === "bug" ? "border-red-500 bg-red-600" : idle}`}>🐞 Bug / imperfección</button>
               {animationOptions.length > 0 && <label className="flex items-center gap-1.5">Animación
                  <select className="rounded border border-neutral-700 bg-neutral-800 px-1.5 py-1" value={slot.animation} onChange={(event) => setAnimations((value) => ({ ...value, [model.id]: event.target.value }))}>
                     {animationOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                  </select></label>}
               <button disabled={running || testMode === "off"} title={testMode === "off" ? "Activa un modo de testing en la configuración inferior" : undefined} onClick={() => testMode !== "off" && void runTests(testMode, sandboxAnimationOptions({ ...slot, terrain: model.terrain }).map((option) => option.id))} className={`${button} ${idle} disabled:cursor-not-allowed disabled:opacity-40`}>▶ Ejecutar tests ({TEST_MODE_LABELS[testMode].label})</button>
               {(slot.object === "fan" || slot.variant === "wall-fan") && <FanEffectControls fanLightOpacity={slot.fanLightOpacity} fanDustAmount={slot.fanDustAmount}
                  onChange={(change) => setFanEffects((value) => ({ ...value, [model.id]: { ...value[model.id], ...change } }))} />}
               {(slot.object === "sensor-01" || slot.object === "sensor-02" || slot.object === "sensor-camera") && <SensorControls {...slot} camera={slot.object === "sensor-camera"} station={slot.object === "sensor-02"}
                  onChange={change => setSensorSettings(value => ({ ...value, [model.id]: { ...value[model.id], ...change } }))} />}
               <label className="flex items-center gap-1.5">Suelo
                  <select className="rounded border border-neutral-700 bg-neutral-800 px-1.5 py-1" value={state.ground} onChange={(event) => patch({ ground: event.target.value as GroundTileType })}>
                     {GROUND_TILE_TYPES.map((type) => <option key={type} value={type}>{GROUND_LABELS[type]}</option>)}
                  </select></label>
               <label className="flex items-center gap-1.5">Casillas {state.tiles}×{state.tiles}
                  <input type="range" min={1} max={LAB_MAX_TILES} step={1} value={state.tiles} onChange={(event) => patch({ tiles: Number(event.target.value) })} className="accent-amber-400" /></label>
               <label className="flex items-center gap-1.5">Hora {state.hour}h
                  <input type="range" min={0} max={24} step={1} value={state.hour} onChange={(event) => patch({ hour: Number(event.target.value) })} className="accent-amber-400" /></label>
            </div>
         </div>
      </div>
   );
}
