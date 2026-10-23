//* @type Component
//* @context Canvas
//* @utility Hue and brightness sliders shared by terrain texture groups and object types.

import { BRIGHTNESS_RANGE, DEFAULT_TUNING, DEFAULT_METAL_TUNING, DEFAULT_TREE_TUNING, HUE_RANGE, TEXTURE_GROUP_LABELS, WOOD_PALETTE_LABELS, useTerrainTextureTuning, type TextureGroup, type WoodPalette } from "../state/terrainTextureTuning";

export function WoodPaletteControls() {
   const palette = useTerrainTextureTuning(state => state.woodPalette);
   const setPalette = useTerrainTextureTuning(state => state.setWoodPalette);
   return <label className="block space-y-1 text-sm">Madera de todas las estructuras
      <select aria-label="Madera de todas las estructuras" className="editor-input w-full rounded bg-neutral-800 p-1" value={palette} onChange={event => setPalette(event.target.value as WoodPalette)}>
         {(Object.keys(WOOD_PALETTE_LABELS) as WoodPalette[]).map(value => <option key={value} value={value}>{WOOD_PALETTE_LABELS[value]}</option>)}
      </select>
   </label>;
}

const track = (background: string) => ({ background, height: 10, borderRadius: 999, appearance: "none" as const, WebkitAppearance: "none" as const });
const HUE_GRADIENT = `linear-gradient(90deg, ${Array.from({ length: 13 }, (_, i) => `hsl(${(i * 30 + 120 - HUE_RANGE + 360) % 360} 70% 45%)`).join(", ")})`;
const BRIGHTNESS_GRADIENT = "linear-gradient(90deg, #2b2b2b, #e8e8e8)";

export default function TextureTuningControls({ group, className = "", labelClassName = "block text-sm" }: { group: TextureGroup; className?: string; labelClassName?: string }) {
   const tuning = useTerrainTextureTuning((state) => state.tunings[group]);
   const setTuning = useTerrainTextureTuning((state) => state.setTuning);
   const defaults = group === "supply-metal" ? DEFAULT_METAL_TUNING : group === "tree" ? DEFAULT_TREE_TUNING : DEFAULT_TUNING;
   const changed = Object.entries(defaults).some(([key, value]) => tuning[key as keyof typeof tuning] !== value);
   return <div className="space-y-2">
      {["house", "enclosure", "nesting-box", "supply-system", "crop-cover", "bags-chest", "chicken-cage", "rack", "tools"].includes(group) && <WoodPaletteControls />}
      <label className={labelClassName}>Tono · {TEXTURE_GROUP_LABELS[group]}: {Math.round(tuning.hue)}°
         <input aria-label={`Tono de ${TEXTURE_GROUP_LABELS[group]}`} className={className} style={track(HUE_GRADIENT)} type="range" min={-HUE_RANGE} max={HUE_RANGE} step={1} value={tuning.hue} onChange={(e) => setTuning(group, { hue: +e.target.value })} />
      </label>
      <label className={labelClassName}>Brillo · {TEXTURE_GROUP_LABELS[group]}: {Math.round(tuning.brightness * 100)}%
         <input aria-label={`Brillo de ${TEXTURE_GROUP_LABELS[group]}`} className={className} style={track(BRIGHTNESS_GRADIENT)} type="range" min={BRIGHTNESS_RANGE[0]} max={BRIGHTNESS_RANGE[1]} step={0.01} value={tuning.brightness} onChange={(e) => setTuning(group, { brightness: +e.target.value })} />
      </label>
      {group === "tree" && <label className={labelClassName}>Aclarar verdes oscuros: {Math.round((tuning.darkGreenLift ?? 1) * 100)}%
         <input aria-label="Aclarar verdes oscuros del árbol" className={className} style={track("linear-gradient(90deg, #293516, #a5b957)")} type="range" min={0} max={3} step={0.01} value={tuning.darkGreenLift ?? 1} onChange={(event) => setTuning(group, { darkGreenLift: +event.target.value })} />
         <span className="block text-xs opacity-70">0% conserva las sombras originales; 100% es el ajuste actual.</span>
      </label>}
      {group === "supply-metal" && ([
         { key: "metalness", label: "Intensidad metálica", max: 1 },
         { key: "roughness", label: "Pulido", max: 1 },
         { key: "reflection", label: "Reflejos", max: 4 },
         { key: "textureStrength", label: "Intensidad de textura", max: 1 },
      ] as const).map(({ key, label, max }) => {
         const value = tuning[key] ?? defaults[key]!;
         const displayed = key === "roughness" ? 1 - value : value;
         return <label key={key} className={labelClassName}>{label}: {Math.round(displayed * 100)}%
            <input aria-label={`${label} del metal`} className={className} type="range" min={0} max={max} step={0.01} value={displayed}
               onChange={(event) => setTuning(group, { [key]: key === "roughness" ? 1 - +event.target.value : +event.target.value })} />
         </label>;
      })}
      <button type="button" className="editor-button" disabled={!changed} onClick={() => setTuning(group, defaults)}>{group === "supply-metal" ? "Restablecer metal" : "Restablecer color"}</button>
      {group === "supply-system" && <details open><summary className={labelClassName}>Metal independiente</summary>
         <TextureTuningControls group="supply-metal" className={className} labelClassName={labelClassName} />
      </details>}
   </div>;
}
