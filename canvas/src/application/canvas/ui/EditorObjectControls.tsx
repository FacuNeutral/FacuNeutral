import type { SceneObject } from "../data/scenarioSchema";
import { animationOptions, resolvedAnimation } from "../shared/editorAnimations";

export default function EditorObjectControls({ object, onChange }: { object: SceneObject; onChange: (patch: Partial<SceneObject>) => void }) {
   const options = animationOptions(object.object, object.variant);
   return <div className="space-y-3">
      <label className="block text-sm">Tamaño: {object.size.toFixed(2)}×<input className="mt-1 w-full" type="range" min="0.25" max="3" step="0.05" value={object.size} onChange={(e) => onChange({ size: +e.target.value })} /></label>
      {!!options.length && <label className="block text-sm">Animación inicial<select className="mt-1 w-full rounded bg-neutral-800 p-2" value={resolvedAnimation(object)} onChange={(e) => onChange({ animation: e.target.value as SceneObject["animation"] })}>
         {options.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
      </select></label>}
      {object.animation === "strong-wind" && <label className="block text-sm">Intensidad del viento<input className="w-full" type="range" min="1" max="4" step="0.1" value={object.windIntensity ?? 4} onChange={(e) => onChange({ windIntensity: +e.target.value })} /></label>}
      {object.object === "farmer" && <fieldset className="space-y-1"><legend className="text-sm">Animaciones secundarias</legend>{(["blink", "mouth"] as const).map((key) => <label className="flex gap-2 text-sm" key={key}>
         <input type="checkbox" checked={(object.secondary ?? ["blink", "mouth"]).includes(key)} onChange={(e) => { const current = object.secondary ?? ["blink", "mouth"]; onChange({ secondary: e.target.checked ? [...current, key] : current.filter((a) => a !== key) }); }} />{key === "blink" ? "Pestañeo" : "Boca"}
      </label>)}</fieldset>}
   </div>;
}
