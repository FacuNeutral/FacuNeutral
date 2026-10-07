import { useEditorStore } from "@/zustand/editor/editor.store";
import type { Scenario } from "../data/scenarioSchema";
import { resolveAtmosphere } from "../environment/atmosphere";
import { NEUTRAL_SUN_TINT } from "../environment/lighting/timeOfDay";

const input = "editor-input";
export function LightingControls({ scene }: { scene: Scenario }) {
   const patch = useEditorStore((s) => s.patchScenario);
   const lighting = scene.lighting ?? { ambient: 1, sun: 1, color: NEUTRAL_SUN_TINT, shadows: true };
   return <section className="editor-card">
      <h3>Iluminación general</h3>
      <label className="block text-sm">Hora: {scene.hour.toFixed(1)}<input className={input} type="range" min="0" max="24" step="0.25" value={scene.hour} onChange={(e) => patch({ hour: +e.target.value })} /></label>
      {(["ambient", "sun"] as const).map((key) => <label key={key} className="block text-sm">{key === "ambient" ? "Luz ambiente" : "Intensidad solar"}: {lighting[key].toFixed(2)}×
         <input className={input} type="range" min="0" max="4" step="0.05" value={lighting[key]} onChange={(e) => patch({ lighting: { ...lighting, [key]: +e.target.value } })} />
      </label>)}
      <label className="flex items-center justify-between text-sm">Color del sol<input aria-label="Color del sol" type="color" value={lighting.color} onChange={(e) => patch({ lighting: { ...lighting, color: e.target.value } })} /></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={lighting.shadows} onChange={(e) => patch({ lighting: { ...lighting, shadows: e.target.checked } })} />Sombras</label>
   </section>;
}
export function AtmosphereControls({ scene }: { scene: Scenario }) {
   const patch = useEditorStore((s) => s.patchScenario);
   const atmosphere = resolveAtmosphere(scene.atmosphere);
   const { effects, particles } = atmosphere;
   const setEffects = (next: Partial<typeof effects>) => patch({ atmosphere: { ...atmosphere, effects: { ...effects, ...next } } });
   const setParticles = (next: Partial<typeof particles>) => patch({ atmosphere: { ...atmosphere, particles: { ...particles, ...next } } });
   const percent = (value: number) => `${Math.round(value * 100)}%`;
   return <>
      <section className="editor-card">
         <h3>Efecto visual<input type="checkbox" role="switch" className="editor-switch" aria-label="Activar shaders" checked={effects.enabled} onChange={(e) => setEffects({ enabled: e.target.checked })} /></h3>
         <label className="block text-sm">Intensidad: {percent(effects.intensity)}
            <input className={input} type="range" min="0" max="1" step="0.05" disabled={!effects.enabled} value={effects.intensity} onChange={(e) => setEffects({ intensity: +e.target.value })} />
         </label>
         <p className="editor-info">Oclusión ambiental, luz solar moteada, brillo, viñeta y gradación cálida ajustados en conjunto.</p>
      </section>
      <section className="editor-card">
         <h3>Partículas<input type="checkbox" role="switch" className="editor-switch" aria-label="Activar partículas" checked={particles.enabled} onChange={(e) => setParticles({ enabled: e.target.checked })} /></h3>
         <label className="block text-sm">Cantidad: {percent(particles.amount)}
            <input className={input} type="range" min="0" max="1" step="0.05" disabled={!particles.enabled} value={particles.amount} onChange={(e) => setParticles({ amount: +e.target.value })} />
         </label>
         <label className="block text-sm">Viento: {percent(particles.wind)}
            <input className={input} type="range" min="0" max="1" step="0.05" disabled={!particles.enabled} value={particles.wind} onChange={(e) => setParticles({ wind: +e.target.value })} />
         </label>
         <p className="editor-info">Hojas, paja, pasto, polvo y polen con dirección, tamaño, opacidad y mezcla automáticos. El viento ajusta velocidad y fuerza de las ráfagas.</p>
      </section>
   </>;
}
export function TerrainControls({ scene }: { scene: Scenario }) {
   const s = useEditorStore();
   return <section className="editor-card">
      <h3>Terreno base</h3>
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
      <p className="editor-info">Estos valores afectan el terreno base. Las baldosas editadas conservan sus cambios hasta restaurarlas desde la barra inferior.</p>
   </section>;
}
