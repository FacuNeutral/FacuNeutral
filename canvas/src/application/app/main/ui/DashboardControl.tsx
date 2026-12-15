import { useRecordAction } from "../data/useActionHistory";
import { useId, useState } from "react";
import { BellRing, Container, Fan, RadioTower, Video } from "lucide-react";
import { dashboard, type DeviceKind } from "../config/dashboard";
import type { DashboardReading, DashboardTelemetry, FarmDevice } from "../data/dashboardSnapshot";
import { equipmentNameMaxLength, useFarmControls } from "../data/farmControls";
import LiveValue from "./LiveValue";

const deviceTypeLabels: Record<DeviceKind, string> = {
   air: "air sensor",
   camera: "camera",
   corn: "feed level sensor",
   ventilation: "ventilation switch",
   water: "water level sensor",
   weather: "weather station",
   window: "window actuator",
};

export default function DashboardControl({ devices, supplies, ventilationStatus, onScan }: {
   devices: FarmDevice[]; supplies: DashboardReading[]; ventilationStatus?: DashboardTelemetry["ventilation"]; onScan?: () => void;
}) {
   const { thresholds, ventilation, saveThresholds, setVentilation, cameraMode, motionSchedule, saveMotionSchedule } = useFarmControls();
   const record = useRecordAction();
   function changeVentilation(source: "manual" | "automatic", enabled: boolean) {
      setVentilation(source, enabled);
      const label = source === "manual" ? "Ventilación manual" : "Ventilación automática";
      record("ventilation", label + (enabled ? " activada" : " desactivada"), "Se cambió la configuración desde Control.");
   }
   const automatic = ventilation?.automatic ?? false;
   const manual = ventilation?.manual ?? false;
   const ventilating = ventilationStatus?.mode === "manual" || ventilationStatus?.mode === "automatic";
   const [message, setMessage] = useState("");
   const [motionMessage, setMotionMessage] = useState("");
   return <>
      <header className="farm-page-heading"><span className="farm-kicker">Tu granja</span><h2>Control</h2><p>Equipos y reglas de aviso, en un solo lugar.</p></header>
      <DeviceNamesForm devices={devices} />
      <SiloNamesForm supplies={supplies} />
      <form className="farm-control-panel" data-tour-target="control-cameras" onChange={() => setMotionMessage("")} onSubmit={event => {
         event.preventDefault();
         const form = new FormData(event.currentTarget);
         const saved = saveMotionSchedule({ enabled: form.has("motion"), from: String(form.get("from")), to: String(form.get("to")) });
         if (saved && JSON.stringify(motionSchedule) !== JSON.stringify(useFarmControls.getState().motionSchedule)) record("camera", "Horario de detección actualizado", form.has("motion") ? `Avisos de movimiento de ${form.get("from")} a ${form.get("to")}.` : "Se desactivó la detección de movimiento.");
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
         <div className="farm-control-heading"><span className="farm-icon-tile"><Fan size={20} aria-hidden="true" /></span><div><h3 id="farm-ventilation-title">Ventilación</h3><p><LiveValue value={automatic && manual ? "Manual y automático" : automatic ? "Modo automático" : ventilation === null ? "Siguiendo el escenario" : "Control manual"} /> · <LiveValue value={ventilating ? "Encendida" : "Apagada"} /></p></div></div>
         <label className="farm-setting farm-control-switch"><span>Encender ventilación manualmente</span><input data-tour-target="ventilation-switch" data-tour-click="true" type="checkbox" role="switch" checked={manual} onChange={event => changeVentilation("manual", event.currentTarget.checked)} /><span className="farm-switch-track" aria-hidden="true" /></label>
         <label className="farm-setting farm-control-switch">
            <span>Modo automático</span>
            <input data-tour-target="ventilation-auto" data-tour-click="true" type="checkbox" role="switch" checked={automatic} onChange={event => changeVentilation("automatic", event.currentTarget.checked)} />
            <span className="farm-switch-track" aria-hidden="true" />
         </label>
         <p className="farm-caption">En modo automático, la ventilación se enciende a partir de {ventilationStatus?.threshold ?? dashboard.simulation.air.threshold} ppm de amoníaco. El encendido manual la mantiene activa incluso por debajo de ese nivel.</p>
      </section>
      <form className="farm-control-panel" data-tour-target="control-thresholds" onChange={() => setMessage("")} onSubmit={event => {
         event.preventDefault();
         const form = new FormData(event.currentTarget);
         const saved = saveThresholds({ water: Number(form.get("water")), corn: Number(form.get("corn")), ammonia: Number(form.get("ammonia")) });
         if (saved && JSON.stringify(thresholds) !== JSON.stringify(useFarmControls.getState().thresholds)) record("alerts", "Umbrales actualizados", `Agua ${form.get("water")} %, maíz ${form.get("corn")} % y amoníaco ${form.get("ammonia")} ppm.`);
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

function DeviceNamesForm({ devices }: { devices: FarmDevice[] }) {
   const record = useRecordAction();
   const saveDeviceName = useFarmControls(state => state.saveDeviceName);
   const pickerId = useId();
   const detailsId = useId();
   const [selectedId, setSelectedId] = useState("");
   const [draft, setDraft] = useState<{ id: string; name: string }>();
   const [message, setMessage] = useState("");
   const connected = devices.filter(device => !device.offline);
   const device = connected.find(device => device.id === selectedId) ?? connected[0];
   const name = draft && draft.id === device?.id ? draft.name : device?.name ?? "";

   return <form className="farm-control-panel" aria-labelledby="farm-device-names-title" onSubmit={event => {
      event.preventDefault();
      if (!device) return;
      if (!name.trim()) {
         setMessage("Ingresá un nombre para el dispositivo.");
         return;
      }
      const saved = saveDeviceName(device, name);
      if (saved && device.name !== name.trim()) record("device", "Dispositivo renombrado", `${device.name} pasó a llamarse ${name.trim()}.`, { area: device.area });
      if (saved) setDraft(undefined);
      setMessage(saved ? "Nombre guardado." : "No se pudo guardar el nombre.");
   }}>
      <div className="farm-control-heading">
         <span className="farm-icon-tile"><RadioTower size={20} aria-hidden="true" /></span>
         <h3 id="farm-device-names-title">Nombres de dispositivos</h3>
      </div>
      {device ? <>
         <div className="farm-field">
            <label htmlFor={pickerId}>Dispositivo conectado</label>
            <select id={pickerId} aria-describedby={detailsId} value={device.id} onChange={event => {
               setSelectedId(event.currentTarget.value);
               setDraft(undefined);
               setMessage("");
            }}>
               {connected.map(item => <option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}
            </select>
            <span id={detailsId}>Tipo: <span lang="en">{deviceTypeLabels[device.kind]}</span> · ID:&nbsp;<code>{device.id}</code></span>
         </div>
         <label className="farm-field farm-device-name">Nombre del dispositivo
            <input value={name} maxLength={equipmentNameMaxLength} required onChange={event => {
               setDraft({ id: device.id, name: event.currentTarget.value });
               setMessage("");
            }} />
         </label>
         <button type="submit" className="farm-button farm-button-primary" disabled={name === device.name}>Guardar nombre</button>
         <p className="farm-control-feedback" role="status">{message}</p>
      </> : <p className="farm-caption">No hay dispositivos conectados.</p>}
   </form>;
}

function SiloNamesForm({ supplies }: { supplies: DashboardReading[] }) {
   const record = useRecordAction();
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
      if (saved && supplies.some(({ silo }) => silo && draft[silo.id]?.trim() && draft[silo.id].trim() !== silo.name)) record("silo", "Nombres de silos actualizados", Object.values(names).join(" · "));
      if (saved) setDraft({});
      setMessage(saved ? "Nombres guardados." : "No se pudieron guardar los nombres en este dispositivo.");
   }}>
      <div className="farm-control-heading"><span className="farm-icon-tile"><Container size={20} aria-hidden="true" /></span><h3>Silos</h3></div>
      {supplies.map(({ silo, label }) => silo && <div className="farm-field farm-silo-field" key={silo.id}>
         <strong className="farm-silo-name">Silo de {label.toLowerCase()}</strong>
         <input name={silo.id} aria-label={`Nombre del silo de ${label.toLowerCase()} · ${silo.name}`}
            aria-describedby={`silo-id-${silo.id}`}
            required maxLength={equipmentNameMaxLength} value={draft[silo.id] ?? silo.name} onChange={event => {
               const name = event.currentTarget.value;
               setDraft(previous => ({ ...previous, [silo.id]: name }));
               setMessage("");
            }} />
         <span id={`silo-id-${silo.id}`}>ID: <code>{silo.id}</code></span>
         <label className="farm-setting farm-control-switch">
            <span>Silo importante</span>
            <input type="checkbox" role="switch" checked={silo.important}
               aria-label={`Silo importante · ${silo.name} · ${silo.id}`} onChange={event => {
                  const saved = setSiloImportance(silo.id, event.currentTarget.checked);
                  if (saved) record("silo", "Prioridad de silo actualizada", `${silo.name} ${event.currentTarget.checked ? "se marcó como importante" : "dejó de ser importante"}.`);
                  setMessage(saved ? "Importancia guardada." : "No se pudo guardar la importancia en este dispositivo.");
               }} />
            <span className="farm-switch-track" aria-hidden="true" />
         </label>
      </div>)}
      <button type="submit" className="farm-button farm-button-primary">Guardar nombres</button>
      <p className="farm-control-feedback" role="status">{message}</p>
   </form>;
}
