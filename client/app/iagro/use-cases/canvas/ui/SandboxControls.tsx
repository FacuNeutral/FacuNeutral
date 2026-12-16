//* @type Component
//* @context Canvas
//* @utility Dark-mode control panel docked on the right of the sandbox: time of day slider, object to show and its animation.

import * as Tabs from "@radix-ui/react-tabs";
import { MAX_TILE_GAP, MAX_TILES, type GroundTileType, type TerrainRelief } from "../scene/terrain/terrain.types";
import type { ChickenAnimation } from "../objects/entities/chicken/Chicken.types";
import type { FarmerAnimation } from "../objects/entities/farmer/Farmer.types";
import { TREE_ANIMATIONS, treeAnimation, type TreeAnimation } from "../objects/environmental/tree/Tree.animations";
import { SANDBOX_SCENARIOS, createSandboxScenario, selectedSandboxScenario } from "../scene/config/sandboxScenarios";
import { SANDBOX_VARIANTS, changeSandboxObject, changeSandboxVariant, defaultSandboxVariant, type SandboxVariant } from "../scene/config/sandboxVariants";
import { MIN_OBJECT_SIZE, MAX_OBJECT_SIZE, sandboxDimensions, objectSize } from "../scene/config/sandboxSizing";
import { sandboxLayout } from "../scene/config/sandboxLayout";
import { isVegetation, MAX_WIND_INTENSITY, MIN_WIND_INTENSITY, windIntensity, type VegetationAnimation } from "../shared/vegetationMotion";
import type { SupplyAnimation } from "../objects/primary/supply-system/SupplySystem.types";
import { CoverLiftControls, FanEffectControls, HouseInteriorControls, SensorControls } from "./EditorObjectControls";
import { SENSOR_WIND_OPTIONS, type SensorSettings, type SensorWind } from "../objects/primary/sensor/Sensor.types";
import type { CropCoverAnimation } from "../objects/primary/crop-cover/CropCover.types";
import TextureTuningControls, { WoodPaletteControls } from "./TextureTuningControls";
import { objectTextureGroup } from "../state/terrainTextureTuning";
import { TEXTURE_GROUPS } from "../state/terrainTextureTuning";
import { TEXTURE_QUALITIES, TEXTURE_QUALITY_LABELS, useTerrainTextureQuality } from "../state/terrainTextureQuality";

import { FAN_SPEED_OPTIONS, type FanSpeed } from "../objects/primary/fan/Fan";

export type SandboxObject = "duck" | "chicken" | "farmer" | "round-leaf" | "long-leaf" | "rock" | "tree" | "flowers" | "house" | "nesting-box" | "supply-system" | "crop-cover" | "enclosure" | "cube" | "bags-chest" | "chicken-cage" | "fan" | "feathers-bag" | "rack" | "straw-stack" | "tools" | "path-lantern" | "sensor-01" | "sensor-02" | "sensor-camera" | "none";

const isBird = (object: SandboxObject) => object === "chicken" || object === "duck";
const isAnimated = (object: SandboxObject) => isBird(object) || object === "farmer";

export interface SandboxControlsState {
   /** Hour of the day, 0 to 24. */
   hour: number;
   scene?: "main";
   /** One ground type for the whole floor, or "random" to mix them. */
   ground: GroundTileType | "random" | "context";
   relief: TerrainRelief;
   /** Tiles per side, up to MAX_TILES. */
   tiles: number;
   /** Space between neighbouring tiles, 0 to MAX_TILE_GAP. */
   gap: number;
   /** Stones on grass and dirt, 0 to 1 (default 1). */
   stones?: number;
   /** Reshuffles random tiles and relief. */
   seed: number;
   /** Objects shown at once, one per tab (up to MAX_SLOTS). */
   slots: SandboxSlot[];
   /** Index of the tab being edited. */
   activeSlot: number;
}

export interface SandboxSlot extends SensorSettings {
   object: SandboxObject;
   /** Uniform multiplier of the object's realistic default dimensions; the pivot stays grounded. */
   size: number;
   variant?: SandboxVariant;
   animation: FanSpeed | ChickenAnimation | FarmerAnimation | VegetationAnimation | TreeAnimation | SupplyAnimation | CropCoverAnimation | SensorWind;
   tankLevel?: number;
   fanLightOpacity?: number;
   fanDustAmount?: number;
   containerLevel?: number;
   windIntensity?: number;
   rollerLift?: number;
   edgeLift?: number;
}

export const MAX_SLOTS = 5;

interface SandboxControlsProps {
   value: SandboxControlsState;
   onChange: (value: SandboxControlsState) => void;
}

const GROUNDS: { id: GroundTileType | "random" | "context"; label: string }[] = [
   { id: "grass", label: "Pasto" },
   { id: "dirt", label: "Tierra de corral" },
   { id: "stone", label: "Camino de piedra" },
   { id: "soil", label: "Tierra cultivada" },
   { id: "straw", label: "Paja del corral" },
   { id: "random", label: "Aleatorio" },
];

const RELIEFS: { id: TerrainRelief; label: string }[] = [
   { id: "flat", label: "Plano" },
   { id: "mountains", label: "Montañas" },
   { id: "ridges", label: "Sierras" },
];

const ENTITIES: { id: SandboxObject; label: string }[] = [
   { id: "chicken", label: "Gallina" },
   { id: "duck", label: "Pato" },
   { id: "farmer", label: "Granjera" },
   { id: "none", label: "Ninguno" },
];

const ENVIRONMENT_OBJECTS: { id: SandboxObject; label: string }[] = [
   { id: "path-lantern", label: "Farola" },
   { id: "supply-system", label: "Tanque y contenedor" },
   { id: "crop-cover", label: "Toldo de cultivo" },
   { id: "enclosure", label: "Paredes y cercas" },
   { id: "house", label: "Casa" },
   { id: "nesting-box", label: "Nidal" },
   { id: "rock", label: "Roca" },
   { id: "tree", label: "Árbol" },
   { id: "bags-chest", label: "Cofre de toallas" },
   { id: "chicken-cage", label: "Cofre cerrado" },
   { id: "fan", label: "Ventilador" },
   { id: "feathers-bag", label: "Bolsa de plumas" },
   { id: "sensor-01", label: "Sensor IoT 01" },
   { id: "sensor-02", label: "Sensor IoT 02" },
   { id: "sensor-camera", label: "Cámara IoT" },
   { id: "rack", label: "Estante de almacén" },
   { id: "straw-stack", label: "Pila de paja" },
   { id: "tools", label: "Herramientas" },
   { id: "flowers", label: "Flores" },
   { id: "round-leaf", label: "Planta de hojas redondeadas" },
   { id: "long-leaf", label: "Planta de hojas largas" },
   { id: "cube", label: "Cubo de prueba" },
];

const FARMER_ANIMATIONS: { id: FarmerAnimation; label: string }[] = [
   { id: "idle", label: "Reposo" },
   { id: "wave", label: "Saludar (3,2 s)" },
   { id: "walk", label: "Caminar" },
   { id: "relax", label: "Relajada" },
   { id: "herding", label: "Arrear animales" },
   { id: "tablet", label: "Leer tablet sentada" },
   { id: "computer", label: "Sentada frente al computador" },
   { id: "tablet-standing", label: "Leer tablet de pie" },
   { id: "tablet-walk", label: "Caminar leyendo la tablet" },
      { id: "hold-chicken", label: "Abrazar gallina" },
      { id: "hold-chicken-walk", label: "Caminar abrazando gallina" },
   { id: "carry", label: "Sostener bolsa de maíz" },
   { id: "carry-walk", label: "Caminar con la bolsa" },
   { id: "pour-corn", label: "Desvanecer bolsa" },
   { id: "press-water", label: "Abrir llave de paso" },
];

const SUPPLY_ANIMATIONS: { id: SupplyAnimation; label: string }[] = [
   { id: "manual", label: "Nivel manual" },
   { id: "fill", label: "Llenar" },
   { id: "drain", label: "Vaciar" },
   { id: "cycle", label: "Ciclo llenar / vaciar" },
];

const CROP_COVER_ANIMATIONS: { id: CropCoverAnimation; label: string }[] = [
   { id: "covered", label: "Cubierto" },
   { id: "rolled", label: "Enrollado" },
   { id: "cover", label: "Cubrir (animación)" },
   { id: "roll", label: "Enrollar (animación)" },
];

const VEGETATION_ANIMATIONS: { id: VegetationAnimation; label: string }[] = [
   { id: "static", label: "estatica" },
   { id: "strong-wind", label: "Viento" },
];

const ANIMATIONS: { id: ChickenAnimation; label: string }[] = [
   { id: "idle", label: "Reposo" },
   { id: "walk", label: "Caminar" },
   { id: "peck", label: "Picotear" },
   { id: "flap", label: "Aletear" },
   { id: "sleep", label: "Dormir" },
   { id: "crow", label: "Cantar" },
];

/** Animation or state choices that apply to the slot's object. */
export function sandboxAnimationOptions(slot: Pick<SandboxSlot, "object" | "variant"> & { terrain?: string }): { id: string; label: string }[] {
   if (slot.terrain?.startsWith("corral-")) return [{ id: "idle", label: "Automático" }, { id: "corral-open", label: "Abrir ventanas" }, { id: "corral-close", label: "Cerrar ventanas (lluvia)" }];
   if (slot.object === "sensor-02") return SENSOR_WIND_OPTIONS;
   return slot.object === "fan" || (slot.object === "enclosure" && slot.variant === "wall-fan") ? FAN_SPEED_OPTIONS : slot.object === "tree" && slot.variant !== "peach" ? [...TREE_ANIMATIONS] : slot.object === "supply-system" ? SUPPLY_ANIMATIONS : slot.object === "crop-cover" ? CROP_COVER_ANIMATIONS : isVegetation(slot.object) ? VEGETATION_ANIMATIONS : slot.object === "farmer" ? FARMER_ANIMATIONS
      : isBird(slot.object) ? (slot.variant === "rooster" ? ANIMATIONS : ANIMATIONS.filter((a) => a.id !== "crow")) : [];
}

interface OptionGroupProps<T extends string> {
    title?: string;
   options: { id: T; label: string }[];
   selected: T;
   onSelect: (id: T) => void;
   disabled?: boolean;
}

function OptionGroup<T extends string>({ title, options, selected, onSelect, disabled }: OptionGroupProps<T>) {
   return (
      <section className={disabled ? "opacity-40" : undefined}>
          {title && <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">{title}</h2>}
         <div className="grid grid-cols-2 gap-2">
            {options.map(({ id, label }) => (
               <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected === id}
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
   const variants = SANDBOX_VARIANTS[slot.object];
   const dimensions = sandboxDimensions(slot);
   const size = objectSize(slot);
   const layout = sandboxLayout(value);
   const textureQuality = useTerrainTextureQuality((state) => state.quality), setTextureQuality = useTerrainTextureQuality((state) => state.setQuality);
   const updateSlot = (patch: Partial<SandboxSlot>) => {
      const scan = slot.object === "sensor-camera" && (patch.cameraScanAngle !== undefined || patch.cameraScanThickness !== undefined)
         ? { cameraScanAngle: patch.cameraScanAngle ?? slot.cameraScanAngle ?? 42, cameraScanThickness: patch.cameraScanThickness ?? slot.cameraScanThickness ?? .008 } : {};
      onChange({ ...value, slots: value.slots.map((s, i) => ({ ...s, ...(i === value.activeSlot ? patch : {}), ...(s.object === "sensor-camera" ? scan : {}) })) });
   };
   const addSlot = () =>
      onChange({ ...value, slots: [...value.slots, { object: "cube", size: 1, animation: "idle" }], activeSlot: value.slots.length });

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
         <section className="space-y-2">
            <OptionGroup title="Escenarios iniciales" options={SANDBOX_SCENARIOS} selected={selectedSandboxScenario(value)}
               onSelect={(id) => { if (id) onChange(createSandboxScenario(id)); }} />
            <p className="text-xs text-neutral-500">Carga los objetos, el suelo y la luz del escenario. Luego puedes editar cada objeto.</p>
         </section>
         <TimeSlider hour={value.hour} onChange={(hour) => onChange({ ...value, hour })} />
         <OptionGroup title="Suelo" options={value.scene === "main" ? [{ id: "context" as const, label: "Según estructura" }, ...GROUNDS] : GROUNDS} selected={value.ground} onSelect={(ground) => onChange({ ...value, ground })} />
         <OptionGroup title="Terreno" options={RELIEFS} selected={value.relief} onSelect={(relief) => onChange({ ...value, relief })} />
         <OptionGroup title="Calidad de texturas (pasto)" options={TEXTURE_QUALITIES.map((id) => ({ id, label: TEXTURE_QUALITY_LABELS[id] }))} selected={textureQuality} onSelect={setTextureQuality} />
         <section className="space-y-2 text-sm text-neutral-300"><WoodPaletteControls />{TEXTURE_GROUPS.map(group => <TextureTuningControls key={group} group={group} className="mt-1 h-2.5 w-full cursor-pointer" labelClassName="block text-xs text-neutral-300" />)}</section>
         <section>
            <div className="mb-2 flex items-center justify-between">
               <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Tamaño del plano</h2>
               <span className="text-sm tabular-nums text-amber-300">
                  {layout.tiles}×{layout.tiles}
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
            <div className="mb-2 mt-4 flex items-center justify-between">
               <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Piedras en el piso</h2>
               <span className="text-sm tabular-nums text-amber-300">{Math.round((value.stones ?? 1) * 100)}%</span>
            </div>
            <input
               type="range"
               min={0}
               max={1}
               step={0.05}
               value={value.stones ?? 1}
               onChange={(event) => onChange({ ...value, stones: Number(event.target.value) })}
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
         <div className="flex flex-wrap gap-1 border-b border-neutral-800">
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
          <Tabs.Root key={`${value.activeSlot}-${isAnimated(slot.object) || slot.object === "none" ? "entities" : "environment"}`}
             defaultValue={isAnimated(slot.object) || slot.object === "none" ? "entities" : "environment"} className="space-y-4">
             <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Objeto</h2>
             <Tabs.List aria-label="Tipos de objetos" className="flex gap-1 border-b border-neutral-800">
                {[
                   { id: "entities", label: "Entidades" },
                   { id: "environment", label: "Entorno" },
                ].map(({ id, label }) => (
                   <Tabs.Trigger
                      key={id}
                      value={id}
                      className="-mb-px rounded-t-md border border-transparent border-b-0 px-3 py-1.5 text-sm text-neutral-400 transition-colors hover:text-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 data-[state=active]:border-neutral-700 data-[state=active]:bg-neutral-800 data-[state=active]:text-amber-300"
                   >
                      {label}
                   </Tabs.Trigger>
                ))}
             </Tabs.List>
             <Tabs.Content value="entities">
                <OptionGroup options={ENTITIES} selected={slot.object} onSelect={(object) => updateSlot(changeSandboxObject(slot, object))} />
             </Tabs.Content>
             <Tabs.Content value="environment">
                <OptionGroup options={ENVIRONMENT_OBJECTS} selected={slot.object} onSelect={(object) => updateSlot(changeSandboxObject(slot, object))} />
             </Tabs.Content>
          </Tabs.Root>
         {variants && (
            <OptionGroup title="Variante" options={variants} selected={slot.variant ?? defaultSandboxVariant(slot.object)}
               onSelect={(variant) => updateSlot(changeSandboxVariant(slot, variant))} />
         )}
         {slot.object !== "none" && (
            <section>
               <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="object-size" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Tamaño del objeto</label>
                  <span className="text-sm tabular-nums text-amber-300">{Math.round(size * 100)}%</span>
               </div>
               <input id="object-size" type="range" min={MIN_OBJECT_SIZE} max={MAX_OBJECT_SIZE} step={0.05}
                  value={size} onChange={(event) => updateSlot({ size: Number(event.target.value) })} className="h-2 w-full cursor-pointer accent-amber-400" />
               <p className="mt-2 text-xs text-neutral-400">{(dimensions.width * size).toFixed(2)} × {(dimensions.depth * size).toFixed(2)} × {(dimensions.height * size).toFixed(2)} m (ancho × fondo × alto)</p>
               <p className="mt-1 text-xs text-neutral-500">Escala uniforme desde el suelo. El plano se amplía si hace falta.</p>
               <button type="button" onClick={() => updateSlot({ size: 1 })} className="mt-2 rounded-md border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 hover:border-neutral-500">Restablecer tamaño realista</button>
            </section>
         )}
         {slot.object === "house" && <HouseInteriorControls roomId={`house-test-${value.activeSlot}`} />}
         {(slot.object === "sensor-01" || slot.object === "sensor-02" || slot.object === "sensor-camera") && <SensorControls {...slot} camera={slot.object === "sensor-camera"} station={slot.object === "sensor-02"} onChange={updateSlot} />}
         {slot.object !== "none" && <TextureTuningControls group={objectTextureGroup(slot.object, slot.variant)} className="mt-1 w-full cursor-pointer" />}
         <OptionGroup<string>
            title={slot.object === "fan" || slot.variant === "wall-fan" ? "Velocidad del ventilador" : "Animación / estado"}
            options={sandboxAnimationOptions(slot)}
            selected={slot.object === "tree" && slot.variant !== "peach" ? treeAnimation(slot.animation) : slot.animation}
            disabled={sandboxAnimationOptions(slot).length === 0}
            onSelect={(animation) => updateSlot({ animation: animation as SandboxSlot["animation"] })}
         />
         {(slot.object === "fan" || slot.variant === "wall-fan") && <FanEffectControls fanLightOpacity={slot.fanLightOpacity} fanDustAmount={slot.fanDustAmount} onChange={updateSlot} />}
         {slot.object === "supply-system" && (
            <section className="space-y-4 rounded-md border border-neutral-700 p-3">
               <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-300">Características únicas</h2>
               {([
                  { key: "tankLevel", label: "Nivel del tanque" },
                  { key: "containerLevel", label: "Nivel del contenedor" },
               ] as const).map(({ key, label }) => (
                  <div key={key}>
                     <div className="mb-2 flex items-center justify-between">
                        <label htmlFor={key} className="text-xs text-neutral-300">{label}</label>
                        <span className="text-xs tabular-nums text-amber-300">{Math.round((slot[key] ?? 0.7) * 100)}%</span>
                     </div>
                     <input id={key} type="range" min={0} max={1} step={0.01} value={slot[key] ?? 0.7}
                        onChange={(event) => updateSlot({ [key]: Number(event.target.value), animation: "manual" })}
                        className="h-2 w-full cursor-pointer accent-amber-400" />
                  </div>
               ))}
               <div className="flex gap-2">
                  <button type="button" onClick={() => updateSlot({ tankLevel: 0, containerLevel: 0, animation: "manual" })} className="rounded border border-neutral-600 px-2 py-1 text-xs">Vacíos con rastro</button>
                  <button type="button" onClick={() => updateSlot({ tankLevel: 1, containerLevel: 1, animation: "manual" })} className="rounded border border-neutral-600 px-2 py-1 text-xs">Llenos</button>
               </div>
               <p className="text-xs text-neutral-400">Los niveles son independientes. Ajustarlos activa el modo manual. Llenar toma 3 segundos y vaciar 6; el ciclo dura 9 segundos. Al vaciarse quedan pequeños charcos de agua o algunos granos de maíz.</p>
            </section>
         )}
         {slot.object === "crop-cover" && (
            <section className="space-y-4 rounded-md border border-neutral-700 p-3">
               <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-300">Alturas del toldo</h2>
               <CoverLiftControls variant={slot.variant} rollerLift={slot.rollerLift} edgeLift={slot.edgeLift} onChange={updateSlot} />
            </section>
         )}
         {isVegetation(slot.object) && slot.animation === "strong-wind" && (
            <section>
               <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="wind-intensity" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Intensidad del viento</label>
                  <span className="text-sm tabular-nums text-amber-300">{windIntensity(slot.windIntensity).toFixed(1)}×</span>
               </div>
               <input id="wind-intensity" type="range" min={MIN_WIND_INTENSITY} max={MAX_WIND_INTENSITY} step={0.1}
                  value={windIntensity(slot.windIntensity)} onChange={(event) => updateSlot({ windIntensity: Number(event.target.value) })}
                  className="h-2 w-full cursor-pointer accent-amber-400" />
               <div className="mt-1 flex justify-between text-xs text-neutral-500">
                  <span>1× · estatica</span>
                  <span>4× · viento fuerte</span>
               </div>
            </section>
         )}
      </aside>
   );
}
