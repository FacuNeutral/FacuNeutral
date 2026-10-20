import type { Scenario } from "../data/scenarioSchema";
import { DEFAULT_LOADING, LOADING_LABELS, LOADING_STAGES, type LoadingSettings } from "../core/loadingPolicy";
import { useEditorStore } from "@/zustand/editor/editor.store";

export default function LoadingControls({ scene }: { scene: Scenario }) {
   const patchScenario = useEditorStore(state => state.patchScenario);
   const settings = scene.loading ?? DEFAULT_LOADING;
   const patch = (value: Partial<LoadingSettings>) => patchScenario({ loading: { ...settings, ...value } });
   return <section className="editor-card">
      <h3>Carga progresiva</h3>
      <label className="editor-check"><input aria-label="Activar carga progresiva" type="checkbox" checked={settings.enabled} onChange={event => patch({ enabled: event.target.checked })} />Cargar el escenario por partes</label>
      <label>Duración objetivo · {settings.targetSeconds} s<input aria-label="Duración objetivo de la carga" type="range" min="0" max="30" step="1" value={settings.targetSeconds} onChange={event => patch({ targetSeconds: +event.target.value })} /></label>
      <p className="editor-info">0 s prepara las partes tan pronto como sea posible. 10 s reparte su aparición; una parte pesada puede necesitar más tiempo.</p>
      <label className="editor-check"><input aria-label="Mostrar puntos de precarga" type="checkbox" checked={settings.points} onChange={event => patch({ points: event.target.checked })} />Mostrar siluetas de puntos</label>
      <label>Color de los puntos<input aria-label="Color de los puntos de precarga" type="color" value={settings.color} onChange={event => patch({ color: event.target.value })} /></label>
      <label>Máximo global de puntos<input aria-label="Máximo global de puntos de precarga" type="number" min="0" max="10000" step="100" value={settings.maxPoints} onChange={event => { const value = +event.target.value; if (Number.isInteger(value) && value >= 0 && value <= 10000) patch({ maxPoints: value }); }} /></label>
      <label>Tamaño de los puntos · {settings.pointSize} px<input aria-label="Tamaño de los puntos de precarga" type="range" min="1" max="5" step="0.5" value={settings.pointSize} onChange={event => patch({ pointSize: +event.target.value })} /></label>
      <h4>Precarga visual por etapa</h4>
      <label>Velo de arriba hacia abajo · {settings.revealSeconds} s<input aria-label="Duración del velo de precarga" type="range" min="0" max="5" step="0.25" value={settings.revealSeconds} onChange={event => patch({ revealSeconds: +event.target.value })} /></label>
      {LOADING_STAGES.map(stage => <label className="editor-check" key={stage}><input aria-label={`Precarga de ${LOADING_LABELS[stage]}`} type="checkbox" checked={settings.stages[stage]} onChange={event => patch({ stages: { ...settings.stages, [stage]: event.target.checked } })} />{LOADING_LABELS[stage]}</label>)}
      <p className="editor-info">Cada parte espera a completar su velo antes de mostrar el modelo, aunque ya esté lista. Esta animación puede extender la duración objetivo. Desactivar una etapa quita sus puntos y su espera objetivo; su contenido siempre se carga. El límite es compartido por todo el canvas, no por modelo. La barra general termina cuando todo está listo.</p>
      <p className="editor-info">Guardado con este escenario, con Deshacer y Rehacer. La secuencia se aplica al próximo arranque.</p>
      <button className="editor-button" onClick={async () => {
         await useEditorStore.getState().save();
         const state = useEditorStore.getState();
         if (state.ready && state.savedRevision === state.revision) location.reload();
      }}>Guardar y probar precarga</button>
   </section>;
}
