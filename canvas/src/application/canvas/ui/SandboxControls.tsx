//* @type Component
//* @context Canvas
//* @utility Dark-mode control panel docked on the right of the sandbox: time of day slider, object to show and its animation.

import { MAX_TILE_GAP, MAX_TILES, type GroundTileType, type TerrainRelief } from "../scene/terrain/terrain.types";
import type { ChickenAnimation } from "../objects/entities/chicken/Chicken.types";
import { FARMER_SECONDARY_ANIMATIONS, type FarmerAnimation, type FarmerSecondaryAnimation } from "../objects/entities/farmer/Farmer.types";

export type SandboxObject = "chicken" | "chicken-white" | "rooster" | "farmer" | "cube" | "none";

const isBird = (object: SandboxObject) => object === "chicken" || object === "chicken-white" || object === "rooster";
const isAnimated = (object: SandboxObject) => isBird(object) || object === "farmer";
const defaultAnimation = (object: SandboxObject) => (object === "farmer" ? "wait" : "idle");

export interface SandboxControlsState {
   /** Hour of the day, 0 to 24. */
   hour: number;
   /** One ground type for the whole floor, or "random" to mix them. */
   ground: GroundTileType | "random";
   relief: TerrainRelief;
   /** Tiles per side, up to MAX_TILES. */
   tiles: number;
   /** Space between neighbouring tiles, 0 to MAX_TILE_GAP. */
   gap: number;
   /** Reshuffles random tiles and relief. */
   seed: number;
   /** Objects shown at once, one per tab (up to MAX_SLOTS). */
   slots: SandboxSlot[];
   /** Index of the tab being edited. */
   activeSlot: number;
}

export interface SandboxSlot {
   object: SandboxObject;
   animation: ChickenAnimation | FarmerAnimation;
   /** Secondary animations left on; they run together with the main one. */
   secondary: FarmerSecondaryAnimation[];
}

export const MAX_SLOTS = 4;

interface SandboxControlsProps {
   value: SandboxControlsState;
   onChange: (value: SandboxControlsState) => void;
}

const GROUNDS: { id: GroundTileType | "random"; label: string }[] = [
   { id: "grass", label: "Pasto" },
   { id: "dirt", label: "Tierra de corral" },
   { id: "stone", label: "Camino de piedra" },
   { id: "soil", label: "Tierra cultivada" },
   { id: "random", label: "Aleatorio" },
];

const RELIEFS: { id: TerrainRelief; label: string }[] = [
   { id: "flat", label: "Plano" },
   { id: "mountains", label: "Montañas" },
   { id: "ridges", label: "Sierras" },
];

const OBJECTS: { id: SandboxObject; label: string }[] = [
   { id: "chicken", label: "Gallina marrón" },
   { id: "chicken-white", label: "Gallina blanca" },
   { id: "rooster", label: "Gallo" },
   { id: "farmer", label: "Granjera" },
   { id: "cube", label: "Cubo de prueba" },
   { id: "none", label: "Ninguno" },
];

const FARMER_ANIMATIONS: { id: FarmerAnimation; label: string }[] = [
   { id: "wait", label: "Espera" },
   { id: "walk", label: "Caminar" },
   { id: "run", label: "Correr" },
   { id: "shoo", label: "Espantar animales" },
];

const FARMER_SECONDARY: { id: FarmerSecondaryAnimation; label: string }[] = [
   { id: "blink", label: "Pestañeo" },
   { id: "mouth", label: "Boca" },
];

const ANIMATIONS: { id: ChickenAnimation; label: string }[] = [
   { id: "idle", label: "Reposo" },
   { id: "walk", label: "Caminar" },
   { id: "peck", label: "Picotear" },
   { id: "flap", label: "Aletear" },
   { id: "sleep", label: "Dormir" },
   { id: "crow", label: "Cantar" },
];

interface OptionGroupProps<T extends string> {
   title: string;
   options: { id: T; label: string }[];
   selected: T;
   onSelect: (id: T) => void;
   disabled?: boolean;
}

function OptionGroup<T extends string>({ title, options, selected, onSelect, disabled }: OptionGroupProps<T>) {
   return (
      <section className={disabled ? "opacity-40" : undefined}>
         <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">{title}</h2>
         <div className="grid grid-cols-2 gap-2">
            {options.map(({ id, label }) => (
               <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelect(id)}
                  className={`rounded-md border px-3 py-2 text-sm transition-colors disabled:cursor-not-allowed ${
                     selected === id
                        ? "border-amber-400 bg-amber-400/15 text-amber-300"
                        : "border-neutral-700 bg-neutral-800 text-neutral-200 hover:border-neutral-500"
                  }`}
               >
                  {label}
               </button>
            ))}
         </div>
      </section>
   );
}

/** Multi-select group: every option is independent, so any mix can be active. */
function ToggleGroup<T extends string>({ title, options, active, onToggle, disabled }: { title: string; options: { id: T; label: string }[]; active: readonly T[]; onToggle: (id: T) => void; disabled?: boolean }) {
   return (
      <section className={disabled ? "opacity-40" : undefined}>
         <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">{title}</h2>
         <div className="grid grid-cols-2 gap-2">
            {options.map(({ id, label }) => (
               <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active.includes(id)}
                  onClick={() => onToggle(id)}
                  className={`rounded-md border px-3 py-2 text-sm transition-colors disabled:cursor-not-allowed ${
                     active.includes(id) ? "border-emerald-400 bg-emerald-400/15 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-500 hover:border-neutral-500"
                  }`}
               >
                  {label}
               </button>
            ))}
         </div>
      </section>
   );
}

function formatHour(hour: number) {
   const h = Math.floor(hour) % 24;
   const m = Math.floor((hour % 1) * 60);
   return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function TimeSlider({ hour, onChange }: { hour: number; onChange: (hour: number) => void }) {
   const isNight = hour < 6 || hour >= 19;
   return (
      <section>
         <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Hora del día</h2>
            <span className="text-sm tabular-nums text-amber-300">
               {isNight ? "🌙" : "☀️"} {formatHour(hour)}
            </span>
         </div>
         <input
            type="range"
            min={0}
            max={23.99}
            step={0.05}
            value={hour}
            onChange={(event) => onChange(Number(event.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full accent-amber-400"
            style={{ background: "linear-gradient(90deg,#1a0f3d 0%,#e8727a 28%,#6bb6ff 48%,#6bb6ff 62%,#ffb56b 75%,#1a0f3d 100%)" }}
         />
         <div className="mt-1 flex justify-between text-[10px] text-neutral-500">
            <span>Noche</span>
            <span>Día</span>
            <span>Noche</span>
         </div>
      </section>
   );
}

export default function SandboxControls({ value, onChange }: SandboxControlsProps) {
   const slot = value.slots[value.activeSlot];
   const updateSlot = (patch: Partial<SandboxSlot>) =>
      onChange({ ...value, slots: value.slots.map((s, i) => (i === value.activeSlot ? { ...s, ...patch } : s)) });
   const addSlot = () =>
      onChange({ ...value, slots: [...value.slots, { object: "cube", animation: "idle", secondary: [...FARMER_SECONDARY_ANIMATIONS] }], activeSlot: value.slots.length });

   const removeSlot = (index: number) => {
      const slots = value.slots.filter((_, i) => i !== index);
      const activeSlot = value.activeSlot > index || value.activeSlot >= slots.length ? Math.max(0, value.activeSlot - 1) : value.activeSlot;
      onChange({ ...value, slots, activeSlot });
   };

   return (
      <aside className="flex h-full w-90   shrink-0 flex-col gap-6 overflow-y-auto border-l border-neutral-800 bg-neutral-900 p-4 text-neutral-100">
         <header>
            <h1 className="text-base font-semibold">Modo prueba</h1>
            <p className="text-xs text-neutral-500">Controles del canvas</p>
         </header>
         <TimeSlider hour={value.hour} onChange={(hour) => onChange({ ...value, hour })} />
         <OptionGroup title="Suelo" options={GROUNDS} selected={value.ground} onSelect={(ground) => onChange({ ...value, ground })} />
         <OptionGroup title="Terreno" options={RELIEFS} selected={value.relief} onSelect={(relief) => onChange({ ...value, relief })} />
         <section>
            <div className="mb-2 flex items-center justify-between">
               <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Tamaño del plano</h2>
               <span className="text-sm tabular-nums text-amber-300">
                  {value.tiles}×{value.tiles}
               </span>
            </div>
            <input
               type="range"
               min={4}
               max={MAX_TILES}
               step={1}
               value={value.tiles}
               onChange={(event) => onChange({ ...value, tiles: Number(event.target.value) })}
               className="h-2 w-full cursor-pointer accent-amber-400"
            />
            <div className="mb-2 mt-4 flex items-center justify-between">
               <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Separación de losas</h2>
               <span className="text-sm tabular-nums text-amber-300">{value.gap.toFixed(3)}</span>
            </div>
            <input
               type="range"
               min={0}
               max={MAX_TILE_GAP}
               step={0.005}
               value={value.gap}
               onChange={(event) => onChange({ ...value, gap: Number(event.target.value) })}
               className="h-2 w-full cursor-pointer accent-amber-400"
            />
            <button
               type="button"
               onClick={() => onChange({ ...value, seed: value.seed + 1 })}
               className="mt-3 w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-neutral-200 hover:border-neutral-500"
            >
               Regenerar azar y relieve
            </button>
         </section>
         <div className="flex gap-1 border-b border-neutral-800">
            {value.slots.map((_, i) => (
               <div key={i} className="group relative">
                  <button
                     type="button"
                     onClick={() => onChange({ ...value, activeSlot: i })}
                     className={`-mb-px rounded-t-md border border-b-0 px-3 py-1.5 text-sm transition-colors ${
                        i === value.activeSlot
                           ? "border-neutral-700 bg-neutral-800 text-amber-300"
                           : "border-transparent text-neutral-400 hover:text-neutral-200"
                     }`}
                  >
                     Objeto {i + 1}
                  </button>
                  {value.slots.length > 1 && (
                     <button
                        type="button"
                        aria-label={`Eliminar objeto ${i + 1}`}
                        onClick={() => removeSlot(i)}
                        className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] leading-none text-white hover:bg-red-400 group-hover:flex"
                     >
                        ×
                     </button>
                  )}
               </div>
            ))}
            {value.slots.length < MAX_SLOTS && (
               <button
                  type="button"
                  aria-label="Agregar objeto"
                  onClick={addSlot}
                  className="-mb-px rounded-t-md border border-transparent px-3 py-1.5 text-sm text-neutral-400 hover:text-neutral-200"
               >
                  +
               </button>
            )}
         </div>
         <OptionGroup title="Objeto" options={OBJECTS} selected={slot.object} onSelect={(object) => updateSlot({ object, ...(isAnimated(object) && { animation: defaultAnimation(object) }) })} />
         <OptionGroup<string>
            title="Animación / estado"
            options={slot.object === "farmer" ? FARMER_ANIMATIONS : slot.object === "rooster" ? ANIMATIONS : ANIMATIONS.filter((a) => a.id !== "crow")}
            selected={slot.animation}
            disabled={!isAnimated(slot.object)}
            onSelect={(animation) => updateSlot({ animation: animation as SandboxSlot["animation"] })}
         />
         <ToggleGroup
            title="Animaciones secundarias"
            options={FARMER_SECONDARY}
            active={slot.secondary}
            disabled={slot.object !== "farmer"}
            onToggle={(id) => updateSlot({ secondary: slot.secondary.includes(id) ? slot.secondary.filter((s) => s !== id) : [...slot.secondary, id] })}
         />
      </aside>
   );
}
