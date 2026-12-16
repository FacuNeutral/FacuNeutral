import { useRecordAction } from "../data/useActionHistory";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, CloudSun, Droplet, Fan, PanelsTopLeft, Search, Signal, Thermometer, Video, Wheat } from "lucide-react";
import { dashboard, type DashboardScenario } from "../config/dashboard";
import { formatSampleTime, type FarmDevice } from "../data/dashboardSnapshot";
import { useFarmControls } from "../data/farmControls";
import { sampleRandom } from "../data/sensorSampling";
import LiveValue from "./LiveValue";

const deviceIcons = { air: Thermometer, weather: CloudSun, camera: Video, water: Droplet, corn: Wheat, ventilation: Fan, window: PanelsTopLeft };
const aliases = { water: "silos", corn: "silos", weather: "clima", camera: "camara", air: "aire", ventilation: "", window: "" };
const { signalRefreshMs, types } = dashboard.devices;

function searchText(value: string) {
   return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase(dashboard.initial.locale);
}

function LastDeviceReading({ delayMs, clockMinute }: { delayMs: number; clockMinute: number }) {
   const minute = useRef(clockMinute);
   const [readAt, setReadAt] = useState(clockMinute);
   useEffect(() => { minute.current = clockMinute; }, [clockMinute]);

   useEffect(() => {
      const nextDelay = () => Math.round(delayMs * (.8 + Math.random() * .4));
      let timer = window.setTimeout(receive, nextDelay());

      function receive() {
         setReadAt(minute.current);
         timer = window.setTimeout(receive, nextDelay());
      }

      return () => window.clearTimeout(timer);
   }, [delayMs]);

   const time = formatSampleTime(readAt);
   return <time dateTime={time}>{time}</time>;
}

interface DashboardDevicesProps {
   clockMinute: number;
   devices: FarmDevice[];
   sampleStart: number;
   ventilating: boolean;
   windowsOpenByDefault: boolean;
   onOpenMonitor: (scenario: DashboardScenario, cameraId?: string) => void;
}

export default function DashboardDevices({ clockMinute, devices, sampleStart, ventilating, windowsOpenByDefault, onOpenMonitor }: DashboardDevicesProps) {
   const [query, setQuery] = useState("");
   const [signalSample, setSignalSample] = useState(() => Math.floor((Date.now() - sampleStart) / signalRefreshMs));
   const record = useRecordAction();
   const manualVentilation = useFarmControls(state => state.ventilation?.manual ?? false);
   const setVentilation = useFarmControls(state => state.setVentilation);
   const windowPositions = useFarmControls(state => state.windowPositions);
   const setWindowOpen = useFarmControls(state => state.setWindowOpen);
   useEffect(() => {
      let timer: number;
      const update = () => {
         const elapsed = Date.now() - sampleStart;
         setSignalSample(Math.floor(elapsed / signalRefreshMs));
         timer = window.setTimeout(update, signalRefreshMs - elapsed % signalRefreshMs);
      };
      update();
      return () => window.clearTimeout(timer);
   }, [sampleStart]);

   const search = searchText(query.trim());
   const groups = new Map<string, FarmDevice[]>();
   for (const device of devices) {
      const type = types[device.kind];
      const zone = dashboard.scenarios[type.scenario].zone;
      if (!searchText([device.name, device.id, zone, type.group, aliases[device.kind], device.offline ? "Sin conexión" : type.connection].join(" ")).includes(search)) continue;
      const group = groups.get(type.group) ?? [];
      group.push(device);
      groups.set(type.group, group);
   }

   return <>
      <header className="farm-page-heading">
         <span className="farm-kicker">Infraestructura</span>
         <h2>Dispositivos conectados</h2>
         <p><LiveValue value={devices.filter(device => !device.offline).length} /> dispositivos en línea.</p>
      </header>
      <label className="farm-search farm-device-search" data-tour-target="device-search"><Search size={16} aria-hidden="true" /><input type="search" value={query} onChange={event => setQuery(event.currentTarget.value)} placeholder="Nombre, ID o tipo" aria-label="Buscar dispositivos" /></label>
      {groups.size === 0 && <p className="farm-empty" role="status">{devices.length ? "No hay dispositivos que coincidan con la búsqueda." : "La escena no tiene sensores instalados."}</p>}
      <div className="farm-stack" data-tour-target="device-list">
         {[...groups].map(([group, members]) => <section className="farm-stack farm-device-group" key={group}>
            <h3>{group}<small><LiveValue value={members.length} /></small></h3>
            {members.map(device => {
               const { kind, id, name, sceneId, offline } = device;
               const type = types[kind];
               const Icon = deviceIcons[kind];
               const signalOffset = Math.floor(sampleRandom(id, sampleStart, signalSample) * 7);
               const isControl = kind === "ventilation" || kind === "window";
               const checked = kind === "ventilation" ? manualVentilation : windowPositions[sceneId] ?? windowsOpenByDefault;
               const details = <>
                  <span className="farm-icon-tile"><Icon size={17} aria-hidden="true" /></span>
                  <span>
                     <strong>{name}</strong>
                     <small className="farm-device-id">ID: {id}</small>
                     <span className="farm-device-telemetry">
                        <small className="farm-device-status">{offline ? "Sin conexión" : "En línea"}</small>
                        {!offline && <>
                           {type.signal !== undefined && <small><Signal size={13} aria-hidden="true" /> <LiveValue value={type.signal - signalOffset} /> dBm</small>}
                           <small>{type.connection}</small>
                        </>}
                     </span>
                     <small>Última lectura · {offline ? "—" : <LastDeviceReading delayMs={type.delayMs} clockMinute={clockMinute} />}</small>
                     {isControl && <small>{kind === "ventilation" ? (ventilating ? "Encendida" : "Apagada") : (checked ? "Abierta" : "Cerrada")}</small>}
                  </span>
               </>;
               return isControl ? <label key={id} className="farm-link-card farm-setting farm-device">
                  {details}
                  <input type="checkbox" role="switch" aria-label={kind === "ventilation" ? "Encender ventilación manualmente" : `Abrir ${name.toLocaleLowerCase(dashboard.initial.locale)}`} checked={checked}
                     onChange={event => {
                        const open = event.currentTarget.checked;
                        if (kind === "ventilation") {
                           setVentilation("manual", open);
                           record("ventilation", open ? "Ventilación manual activada" : "Ventilación manual desactivada", "Control manual desde Dispositivos.");
                        } else {
                           setWindowOpen(sceneId, open);
                           record("window", `${name} ${open ? "abierta" : "cerrada"}`, "Se cambió la posición desde Dispositivos.");
                        }
                     }} />
                  <span className="farm-switch-track" aria-hidden="true" />
               </label> : <button type="button" key={id} className="farm-link-card farm-device" data-offline={offline} onClick={() => onOpenMonitor(type.scenario, kind === "camera" ? id : undefined)}>
                  {details}
                  <ChevronRight size={16} aria-hidden="true" />
               </button>;
            })}
         </section>)}
      </div>
   </>;
}
