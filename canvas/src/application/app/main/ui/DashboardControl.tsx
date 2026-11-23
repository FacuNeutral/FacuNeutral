import { useState } from "react";
import { BellRing, Container, Fan, RotateCcw, Video } from "lucide-react";
import type { DashboardReading } from "../data/dashboardSnapshot";
import { siloNameMaxLength, useFarmControls } from "../data/farmControls";
import LiveValue from "./LiveValue";

export default function DashboardControl({ supplies, ventilating, onScan }: { supplies: DashboardReading[]; ventilating: boolean; onScan?: () => void }) {
   const { thresholds, ventilation, saveThresholds, setVentilation, cameraMode, motionSchedule, saveMotionSchedule } = useFarmControls();
   const [message, setMessage] = useState("");
   const [motionMessage, setMotionMessage] = useState("");
   return <>
      <header className="farm-page-heading"><span className="farm-kicker">Tu granja</span><h2>Control</h2><p>Equipos y reglas de aviso, en un solo lugar.</p></header>
      <SiloNamesForm supplies={supplies} />
      <form className="farm-control-panel" data-tour-target="control-cameras" onChange={() => setMotionMessage("")} onSubmit={event => {
         event.preventDefault();
         const form = new FormData(event.currentTarget);
         const saved = saveMotionSchedule({ enabled: form.has("motion"), from: String(form.get("from")), to: String(form.get("to")) });
         setMotionMessage(saved ? "Horario guardado." : "No se pudo guardar el horario.");
      }}>
         <div className="farm-control-heading"><span className="farm-icon-tile"><Video size={20} aria-hidden="true" /></span><h3>Cámaras</h3></div>
         <button type="button" className="farm-button farm-button-primary" disabled={!onScan || cameraMode === "scanning"} onClick={onScan}>
            <LiveValue value={cameraMode === "scanning" ? "Escaneo en curso" : "Escanear entidades"} />
         </button>
         {!onScan && <p className="farm-caption">Escaneo disponible con la vista 3D activa.</p>}
         <label className="farm-setting farm-control-switch">
            <span>Guardar alertas de movimiento exterior</span>
            <input name="motion" type="checkbox" role="switch" defaultChecked={motionSchedule.enabled} />
            <span className="farm-switch-track" aria-hidden="true" />
         </label>
         <div className="farm-motion-schedule">
            <label className="farm-field">Desde<input name="from" type="time" defaultValue={motionSchedule.from} required /></label>
            <label className="farm-field">Hasta<input name="to" type="time" defaultValue={motionSchedule.to} required /></label>
         </div>
         <p className="farm-caption">Usá la misma hora para registrar todo el día. El registro funciona mientras la escena está activa.</p>
         <button type="submit" className="farm-button">Guardar horario</button>
         <p className="farm-control-feedback" role="status">{motionMessage}</p>
      </form>
      <section className="farm-control-panel" data-tour-target="control-ventilation" aria-labelledby="farm-ventilation-title">
         <div className="farm-control-heading"><span className="farm-icon-tile"><Fan size={20} aria-hidden="true" /></span><div><h3 id="farm-ventilation-title">Ventilación</h3><p><LiveValue value={ventilation === null ? "Siguiendo el escenario" : "Control manual"} /> · <LiveValue value={ventilating ? "Encendida" : "Apagada"} /></p></div></div>
         <label className="farm-setting farm-control-switch"><span>Encender ventilación</span><input data-tour-target="ventilation-switch" data-tour-click="true" type="checkbox" role="switch" checked={ventilating} onChange={event => setVentilation(event.currentTarget.checked)} /><span className="farm-switch-track" aria-hidden="true" /></label>
         {ventilation !== null && <button type="button" className="farm-control-reset" onClick={() => setVentilation(null)}><RotateCcw size={13} aria-hidden="true" />Volver al escenario</button>}
         <p className="farm-caption">El modo manual se mantiene durante esta sesión.</p>
      </section>
      <form className="farm-control-panel" data-tour-target="control-thresholds" onChange={() => setMessage("")} onSubmit={event => {
         event.preventDefault();
         const form = new FormData(event.currentTarget);
         const saved = saveThresholds({ water: Number(form.get("water")), corn: Number(form.get("corn")), ammonia: Number(form.get("ammonia")) });
         setMessage(saved ? "Umbrales guardados. Los avisos ya usan estos valores." : "No se pudieron guardar los umbrales en este dispositivo.");
      }}>
         <div className="farm-control-heading"><span className="farm-icon-tile"><BellRing size={19} aria-hidden="true" /></span><div><h3>Cuándo avisarte</h3><p>Personalizá el punto de aviso.</p></div></div>
         <div className="farm-threshold-fields">
            <label><span>Agua por debajo de</span><span className="farm-threshold-input"><input name="water" type="number" min="1" max="100" step="1" required defaultValue={thresholds.water} />%</span></label>
            <label><span>Alimento por debajo de</span><span className="farm-threshold-input"><input name="corn" type="number" min="1" max="100" step="1" required defaultValue={thresholds.corn} />%</span></label>
            <label><span>Amoníaco a partir de</span><span className="farm-threshold-input"><input name="ammonia" type="number" min="1" max="1000" step="1" required defaultValue={thresholds.ammonia} />ppm</span></label>
         </div>
         <p className="farm-caption">Estos valores ajustan las notificaciones; no cambian el encendido automático de los equipos.</p>
         <button type="submit" className="farm-button farm-button-primary">Guardar umbrales</button>
         <p className="farm-control-feedback" role="status">{message}</p>
      </form>
   </>;
}

function SiloNamesForm({ supplies }: { supplies: DashboardReading[] }) {
   const saveSiloNames = useFarmControls(state => state.saveSiloNames);
   const setSiloImportance = useFarmControls(state => state.setSiloImportance);
   const [draft, setDraft] = useState<Record<string, string>>({});
   const [message, setMessage] = useState("");
   return <form className="farm-control-panel" data-tour-target="control-silos" onSubmit={event => {
      event.preventDefault();
      const names = Object.fromEntries(new FormData(event.currentTarget));
      if (Object.values(names).some(name => !String(name).trim())) {
         setMessage("Ingresá un nombre para cada silo.");
         return;
      }
      const saved = saveSiloNames(Object.fromEntries(Object.entries(names).map(([id, name]) => [id, String(name)])));
      if (saved) setDraft({});
      setMessage(saved ? "Nombres guardados." : "No se pudieron guardar los nombres en este dispositivo.");
   }}>
      <div className="farm-control-heading"><span className="farm-icon-tile"><Container size={20} aria-hidden="true" /></span><h3>Silos</h3></div>
      {supplies.map(({ silo, label }) => silo && <div className="farm-field farm-silo-field" key={silo.id}>
         <strong className="farm-silo-name">Silo de {label.toLowerCase()}</strong>
         <input name={silo.id} aria-label={`Nombre del silo de ${label.toLowerCase()} · ${silo.name}`}
            aria-describedby={`silo-id-${silo.id}`}
            required maxLength={siloNameMaxLength} value={draft[silo.id] ?? silo.name} onChange={event => {
               const name = event.currentTarget.value;
               setDraft(previous => ({ ...previous, [silo.id]: name }));
               setMessage("");
            }} />
         <span id={`silo-id-${silo.id}`}>ID <code>{silo.id}</code></span>
         <label className="farm-setting farm-control-switch">
            <span>Silo importante</span>
            <input type="checkbox" role="switch" checked={silo.important}
               aria-label={`Silo importante · ${silo.name} · ${silo.id}`} onChange={event => {
                  const saved = setSiloImportance(silo.id, event.currentTarget.checked);
                  setMessage(saved ? "Importancia guardada." : "No se pudo guardar la importancia en este dispositivo.");
               }} />
            <span className="farm-switch-track" aria-hidden="true" />
         </label>
      </div>)}
      <button type="submit" className="farm-button farm-button-primary">Guardar nombres</button>
      <p className="farm-control-feedback" role="status">{message}</p>
   </form>;
}
