import { useEditorStore } from "@/zustand/editor/editor.store";
import type { Scenario } from "../data/scenarioSchema";

const input = "mt-1 w-full rounded bg-neutral-800 p-2";
export function LightingControls({ scene }: { scene: Scenario }) {
   const patch = useEditorStore((s) => s.patchScenario);
   const lighting = scene.lighting ?? { ambient: 1, sun: 1, color: "#fff3de", shadows: true };
   return <section className="space-y-3 rounded border border-neutral-600 p-3">
      <h2 className="font-semibold">Iluminación general</h2>
      <label className="block text-sm">Hora: {scene.hour.toFixed(1)}<input className={input} type="range" min="0" max="24" step="0.25" value={scene.hour} onChange={(e) => patch({ hour: +e.target.value })} /></label>
      {(["ambient", "sun"] as const).map((key) => <label key={key} className="block text-sm">{key === "ambient" ? "Luz ambiente" : "Intensidad solar"}: {lighting[key].toFixed(2)}×
         <input className={input} type="range" min="0" max="4" step="0.05" value={lighting[key]} onChange={(e) => patch({ lighting: { ...lighting, [key]: +e.target.value } })} />
      </label>)}
      <label className="flex items-center justify-between text-sm">Color del sol<input aria-label="Color del sol" type="color" value={lighting.color} onChange={(e) => patch({ lighting: { ...lighting, color: e.target.value } })} /></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={lighting.shadows} onChange={(e) => patch({ lighting: { ...lighting, shadows: e.target.checked } })} />Sombras</label>
   </section>;
}
export function TerrainControls({ scene }: { scene: Scenario }) {
   const s = useEditorStore();
   return <section className="space-y-3 rounded border border-neutral-600 p-3">
      <h2 className="font-semibold">Edición del terreno</h2>
      <label className="block text-sm">Baldosas por lado (4–40)<input className={input} type="number" min="4" max="40" value={scene.tiles} onChange={(e) => s.patchScenario({ tiles: +e.target.value })} /></label>
      <label className="block text-sm">Suelo general<select className={input} value={scene.ground} onChange={(e) => s.patchScenario({ ground: e.target.value as Scenario["ground"] })}>
         <option value="context">Distribución de la granja</option><option value="grass">Pasto</option><option value="dirt">Tierra</option><option value="stone">Piedra</option><option value="soil">Cultivo</option>
      </select></label>
      <label className="block text-sm">Relieve<select aria-label="Relieve" className={input} value={scene.relief ?? "flat"} onChange={(e) => s.patchScenario({ relief: e.target.value as Scenario["relief"] })}>
         <option value="flat">Plano</option><option value="mountains">Montañas</option><option value="ridges">Sierras</option>
      </select></label>
      <label className="block text-sm">Semilla<input className={input} type="number" min="1" max="99999" value={scene.seed ?? 1} onChange={(e) => s.patchScenario({ seed: +e.target.value })} /></label>
      <label className="block text-sm">Separación: {(scene.gap ?? 0.035).toFixed(3)}<input className={input} type="range" min="0" max="0.085" step="0.005" value={scene.gap ?? 0.035} onChange={(e) => s.patchScenario({ gap: +e.target.value })} /></label>
      <label className="block text-sm">Piedras: {Math.round((scene.stones ?? 0) * 100)}%<input className={input} type="range" min="0" max="1" step="0.05" value={scene.stones ?? 0} onChange={(e) => s.patchScenario({ stones: +e.target.value })} /></label>
      <label className="block text-sm">Herramienta<select aria-label="Herramienta" className={input} value={s.terrainTool} onChange={(e) => s.set({ terrainTool: e.target.value as typeof s.terrainTool })}>
         <option value="paint">Pintar suelo</option><option value="raise">Elevar 0,5</option><option value="lower">Bajar 0,5</option><option value="flatten">Nivelar a cero</option><option value="reset">Restaurar baldosa</option>
      </select></label>
      {s.terrainTool === "paint" && <label className="block text-sm">Suelo del pincel<select className={input} value={s.terrainType} onChange={(e) => s.set({ terrainType: e.target.value as typeof s.terrainType })}>
         <option value="grass">Pasto</option><option value="dirt">Tierra</option><option value="stone">Piedra</option><option value="soil">Cultivo</option>
      </select></label>}
      <label className="block text-sm">Pincel: {s.brushRadius * 2 + 1} × {s.brushRadius * 2 + 1}<input className={input} type="range" min="0" max="3" step="1" value={s.brushRadius} onChange={(e) => s.set({ brushRadius: +e.target.value })} /></label>
      <p className="text-xs text-neutral-400">Haz clic sobre el terreno para aplicar el pincel. Los objetos siguen la altura de su baldosa.</p>
      <button className="rounded border border-neutral-600 px-3 py-2 text-sm" onClick={() => s.patchScenario({ terrainCells: {} })}>Restaurar todas las baldosas al suelo y relieve generales</button>
   </section>;
}
