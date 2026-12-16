//* @type Component
//* @context Canvas
//* @utility Hue and brightness sliders shared by terrain texture groups and object types.

import { BRIGHTNESS_RANGE, DEFAULT_TUNING, DEFAULT_METAL_TUNING, DEFAULT_TREE_TUNING, HUE_RANGE, TEXTURE_GROUP_LABELS, CORRAL_PAINT_PARTS, CORRAL_PAINT_LABELS, useTerrainTextureTuning, type TextureGroup } from "../state/terrainTextureTuning";

export function WoodPaletteControls() {
   const paint = useTerrainTextureTuning(state => state.corralPaint);
   const setPaint = useTerrainTextureTuning(state => state.setCorralPaint);
   return <fieldset className="space-y-2 text-sm">
      <legend>Pintura blanca · solo corral</legend>
      {CORRAL_PAINT_PARTS.map(part => <label key={part} className="flex items-center gap-2">
         <input type="checkbox" checked={paint[part]} onChange={event => setPaint(part, event.target.checked)} />
         {CORRAL_PAINT_LABELS[part]}
      </label>)}
   </fieldset>;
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
      {group === "enclosure" && <WoodPaletteControls />}
      <label className={labelClassName}>Tono{group === "tree" ? " diurno" : ""} · {TEXTURE_GROUP_LABELS[group]}: {Math.round(tuning.hue)}°
         <input aria-label={`Tono de ${TEXTURE_GROUP_LABELS[group]}`} className={className} style={track(HUE_GRADIENT)} type="range" min={-HUE_RANGE} max={HUE_RANGE} step={1} value={tuning.hue} onChange={(e) => setTuning(group, { hue: +e.target.value })} />
      </label>
      <label className={labelClassName}>Brillo{group === "tree" ? " diurno" : ""} · {TEXTURE_GROUP_LABELS[group]}: {Math.round(tuning.brightness * 100)}%
         <input aria-label={`Brillo de ${TEXTURE_GROUP_LABELS[group]}`} className={className} style={track(BRIGHTNESS_GRADIENT)} type="range" min={BRIGHTNESS_RANGE[0]} max={BRIGHTNESS_RANGE[1]} step={0.01} value={tuning.brightness} onChange={(e) => setTuning(group, { brightness: +e.target.value })} />
      </label>
      {group === "tree" && <label className={labelClassName}>Aclarar verdes oscuros de día: {Math.round((tuning.darkGreenLift ?? 1) * 100)}%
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
      {group === "tree" && <fieldset className="space-y-2">
         <legend>Ajuste nocturno · Árboles</legend>
         <p className="text-xs opacity-70">Se aplica gradualmente al anochecer y vuelve al ajuste diurno al amanecer.</p>
         <label className={labelClassName}>Tono nocturno: {Math.round(tuning.nightHue ?? tuning.hue)}°
            <input aria-label="Tono nocturno de árboles" className={className} style={track(HUE_GRADIENT)} type="range" min={-HUE_RANGE} max={HUE_RANGE} step={1} value={tuning.nightHue ?? tuning.hue} onChange={event => setTuning(group, { nightHue: +event.target.value })} />
         </label>
         <label className={labelClassName}>Brillo nocturno: {Math.round((tuning.nightBrightness ?? tuning.brightness) * 100)}%
            <input aria-label="Brillo nocturno de árboles" className={className} style={track(BRIGHTNESS_GRADIENT)} type="range" min={BRIGHTNESS_RANGE[0]} max={BRIGHTNESS_RANGE[1]} step={0.01} value={tuning.nightBrightness ?? tuning.brightness} onChange={event => setTuning(group, { nightBrightness: +event.target.value })} />
         </label>
         <label className={labelClassName}>Aclarar verdes oscuros de noche: {Math.round((tuning.nightDarkGreenLift ?? tuning.darkGreenLift ?? 1) * 100)}%
            <input aria-label="Aclarar verdes oscuros de árboles de noche" className={className} style={track("linear-gradient(90deg, #293516, #a5b957)")} type="range" min={0} max={3} step={0.01} value={tuning.nightDarkGreenLift ?? tuning.darkGreenLift ?? 1} onChange={event => setTuning(group, { nightDarkGreenLift: +event.target.value })} />
         </label>
         <button type="button" className="editor-button" onClick={() => setTuning(group, { nightHue: undefined, nightBrightness: undefined, nightDarkGreenLift: undefined })}>Igualar al ajuste diurno</button>
      </fieldset>}
      {group === "supply-system" && <details open><summary className={labelClassName}>Metal independiente</summary>
         <TextureTuningControls group="supply-metal" className={className} labelClassName={labelClassName} />
      </details>}
   </div>;
}
