//* @type Component
//* @context Canvas
//* @utility Hue and brightness sliders for one terrain texture group: the hue slider shows the resulting tones, the brightness slider goes from dark to light gray.

import { BRIGHTNESS_RANGE, DEFAULT_TUNING, HUE_RANGE, TEXTURE_GROUP_LABELS, useTerrainTextureTuning, type TextureGroup } from "../state/terrainTextureTuning";

const track = (background: string) => ({ background, height: 10, borderRadius: 999, appearance: "none" as const, WebkitAppearance: "none" as const });
const HUE_GRADIENT = `linear-gradient(90deg, ${Array.from({ length: 13 }, (_, i) => `hsl(${(i * 30 + 120 - HUE_RANGE + 360) % 360} 70% 45%)`).join(", ")})`;
const BRIGHTNESS_GRADIENT = "linear-gradient(90deg, #2b2b2b, #e8e8e8)";

export default function TextureTuningControls({ group, className = "", labelClassName = "block text-sm" }: { group: TextureGroup; className?: string; labelClassName?: string }) {
   const tuning = useTerrainTextureTuning((state) => state.tunings[group]);
   const setTuning = useTerrainTextureTuning((state) => state.setTuning);
   const changed = tuning.hue !== DEFAULT_TUNING.hue || tuning.brightness !== DEFAULT_TUNING.brightness;
   return <div className="space-y-2">
      <label className={labelClassName}>Tono · {TEXTURE_GROUP_LABELS[group]}: {Math.round(tuning.hue)}°
         <input aria-label={`Tono de ${TEXTURE_GROUP_LABELS[group]}`} className={className} style={track(HUE_GRADIENT)} type="range" min={-HUE_RANGE} max={HUE_RANGE} step={1} value={tuning.hue} onChange={(e) => setTuning(group, { hue: +e.target.value })} />
      </label>
      <label className={labelClassName}>Brillo · {TEXTURE_GROUP_LABELS[group]}: {Math.round(tuning.brightness * 100)}%
         <input aria-label={`Brillo de ${TEXTURE_GROUP_LABELS[group]}`} className={className} style={track(BRIGHTNESS_GRADIENT)} type="range" min={BRIGHTNESS_RANGE[0]} max={BRIGHTNESS_RANGE[1]} step={0.01} value={tuning.brightness} onChange={(e) => setTuning(group, { brightness: +e.target.value })} />
      </label>
      <button type="button" className="editor-button" disabled={!changed} onClick={() => setTuning(group, DEFAULT_TUNING)}>Restablecer color</button>
   </div>;
}
