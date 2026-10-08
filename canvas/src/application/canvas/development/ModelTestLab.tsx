//* @type Component
//* @context Canvas
//* @utility Exclusive model test lab: one model on an up-to-8x8 floor, seven fixed views, plain or shader rendering and a per-model review list (new / checked / bug).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import CanvasViewport from "../core/CanvasViewport";
import TimeOfDayLighting from "../environment/lighting/TimeOfDayLighting";
import SceneEffects from "../environment/effects/SceneEffects";
import Terrain from "../scene/terrain/Terrain";
import { GROUND_TILE_TYPES, type GroundTileType } from "../scene/terrain/terrain.types";
import { sandboxAnimationOptions } from "../ui/SandboxControls";
import LabModel from "./lab/LabModel";
import LabCameraRig from "./lab/LabCameraRig";
import { LAB_MAX_TILES, LAB_MODELS, LAB_VIEWS, labSlot, loadLabState, saveLabState, type LabReview, type LabState } from "./lab/labCatalog";

const GROUND_LABELS: Record<GroundTileType, string> = { grass: "Pasto", dirt: "Tierra", stone: "Piedra", soil: "Cultivo" };
const button = "rounded border px-2.5 py-1.5 text-xs font-medium transition-colors";
const idle = "border-neutral-700 text-neutral-300 hover:border-neutral-500";
const active = "border-amber-400 bg-amber-400 text-neutral-950";

function Lights({ underside, hour }: { underside: boolean; hour: number }) {
   if (!underside) return <TimeOfDayLighting hour={hour} />;
   // Plain neutral background and even light from every side: nothing hides the underside.
   return <>
      <color attach="background" args={["#262626"]} />
      <hemisphereLight args={["#ffffff", "#ffffff", 1.6]} />
      <directionalLight position={[4, -8, 5]} intensity={1.6} />
      <directionalLight position={[-5, 6, -4]} intensity={0.8} />
   </>;
}

export default function ModelTestLab({ onSandbox, onEditor }: { onSandbox: () => void; onEditor: () => void }) {
   const [state, setState] = useState<LabState>(loadLabState);
   const [animations, setAnimations] = useState<Record<string, string>>({});
   const [revision, setRevision] = useState(0);
   const target = useRef<Group>(null);
   useEffect(() => saveLabState(state), [state]);

   const model = LAB_MODELS.find((entry) => entry.id === state.modelId)!;
   const slot = useMemo(() => {
      const base = labSlot(model);
      const animation = animations[model.id];
      return animation ? { ...base, animation: animation as typeof base.animation } : base;
   }, [model, animations]);
   const animationOptions = sandboxAnimationOptions(slot);
   const underside = state.view === "bottom";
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

   const tileType = useCallback(() => state.ground, [state.ground]);
   const order = { undefined: 0, bug: 1, checked: 2 } as const;
   const sorted = [...LAB_MODELS].sort((a, b) => order[`${state.reviews[a.id]}` as keyof typeof order] - order[`${state.reviews[b.id]}` as keyof typeof order]);
   const current = state.reviews[model.id];

   return (
      <div className="relative flex h-full w-full bg-neutral-950 text-neutral-100">
         <aside className="flex h-full w-64 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900">
            <div className="space-y-2 border-b border-neutral-800 p-3">
               <h1 className="text-sm font-semibold">Pruebas de modelos</h1>
               <div className="flex gap-2">
                  <button className={`${button} ${idle}`} onClick={onSandbox}>Sandbox</button>
                  <button className={`${button} ${idle}`} onClick={onEditor}>Editar escenario</button>
               </div>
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
                  {LAB_VIEWS.map((view) => <button key={view.id} onClick={() => patch({ view: view.id })} className={`${button} ${state.view === view.id ? active : idle}`}>{view.key} · {view.label}</button>)}
                  <button onClick={() => setRevision((value) => value + 1)} className={`${button} ${idle}`}>Encuadrar</button>
               </div>
               <div className="flex gap-1.5">
                  <button onClick={() => patch({ effects: false })} className={`${button} ${!state.effects ? active : idle}`}>Sin efectos</button>
                  <button onClick={() => patch({ effects: true })} className={`${button} ${state.effects ? active : idle}`}>Con shaders</button>
               </div>
            </div>

            <div className="min-h-0 flex-1">
               <CanvasViewport>
                  <Lights underside={underside} hour={state.hour} />
                  {!underside && <Terrain tiles={state.tiles} tileType={tileType} relief="flat" gap={0.01} stones={0} />}
                  <LabModel ref={target} slot={slot} />
                  <LabCameraRig target={target} view={state.view} revision={revision} modelKey={`${model.id}-${state.tiles}`} />
                  {state.effects && <SceneEffects intensity={0.7} hour={state.hour} wind={0.5} />}
               </CanvasViewport>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-neutral-800 bg-neutral-900 p-2 text-xs">
               <strong className="text-sm">{model.label}</strong>
               <button onClick={() => review(model.id, "checked")} className={`${button} ${current === "checked" ? "border-emerald-500 bg-emerald-600" : idle}`}>✔ Checked</button>
               <button onClick={() => review(model.id, "bug")} className={`${button} ${current === "bug" ? "border-red-500 bg-red-600" : idle}`}>🐞 Bug / imperfección</button>
               {animationOptions.length > 0 && <label className="flex items-center gap-1.5">Animación
                  <select className="rounded border border-neutral-700 bg-neutral-800 px-1.5 py-1" value={slot.animation} onChange={(event) => setAnimations((value) => ({ ...value, [model.id]: event.target.value }))}>
                     {animationOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                  </select></label>}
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
