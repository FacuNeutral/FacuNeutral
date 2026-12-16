import type { OptimizationSettings, Scenario } from "../data/scenarioSchema";
import { DEFAULT_OPTIMIZATION, OPTIMIZATION_MODES, protectedBounds } from "../scene/optimization";
import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import LoadingControls from "./LoadingControls";
import { DEFAULT_LOADING } from "../core/loadingPolicy";

export default function OptimizationControls({ scene }: { scene: Scenario }) {
   const patchScenario = useEditorStore(s => s.patchScenario);
   const settings = scene.optimization ?? DEFAULT_OPTIMIZATION;
   const bounds = protectedBounds(scene);
   const patch = (value: Partial<OptimizationSettings>) => patchScenario({ optimization: { ...settings, ...value } });
   return <>
      <LoadingControls scene={scene} />
      <section className="editor-card">
         <h3>Optimization</h3>
         <label>Modo manual<select aria-label="Modo de optimización" value={settings.mode} onChange={e => patch({ mode: e.target.value as OptimizationSettings["mode"] })}>
            {OPTIMIZATION_MODES.map(option => <option key={option.id} value={option.id}>{option.label} · DPI {option.dpr}</option>)}
         </select></label>
         <p className="editor-info">El modo se mantiene al mover, girar o acercar la cámara.</p>
         <ul className="editor-info">
            <li>Default: DPI 1.25, terreno y objetos completos.</li>
            <li>Full view: DPI 1, terreno y objetos completos.</li>
            <li>Optimized: DPI 1.25, solo la zona protegida y contornos violetas de todos los objetos exteriores, incluida la casa.</li>
            <li>Full zoom: DPI 1.5, solo la zona protegida, sin contornos exteriores.</li>
         </ul>
         <label>Color del lineado<input aria-label="Color del mallado" type="color" value={scene.loading?.color ?? DEFAULT_LOADING.color} onChange={e => patchScenario({ loading: { ...(scene.loading ?? DEFAULT_LOADING), color: e.target.value } })} /></label>
         <label>Grosor del lineado: {settings.lineWidth} px<input aria-label="Grosor del lineado" type="range" min="1" max="6" step="0.5" value={settings.lineWidth} onChange={e => patch({ lineWidth: +e.target.value })} /></label>
         <p className="editor-info">Los contornos son persistentes y no dependen del terreno ni del zoom. Los modelos exteriores y sus texturas no se renderizan: solo se dibujan líneas simplificadas.</p>
      </section>
      <section className="editor-card">
         <h3>Zona protegida · baldosas</h3>
         <p className="editor-info">Por defecto sigue los corrales con una baldosa de margen. Los objetos que tocan esta zona se conservan completos.</p>
         <div className="editor-number-grid">{(["minX", "maxX", "minZ", "maxZ"] as const).map(key => <label key={key}>{key}<input aria-label={`Zona protegida ${key}`} type="number" step="1" min="-100" max="100" value={bounds[key]} onChange={e => patch({ protectedBounds: { ...bounds, [key]: +e.target.value } })} /></label>)}</div>
         <button className="editor-button" onClick={() => patch({ protectedBounds: undefined })}>Usar perímetro de corrales</button>
      </section>
   </>;
}
