import { useEffect, useState } from "react";
import { ChevronRight, Search, Signal } from "lucide-react";
import { dashboard, type DashboardScenario } from "../config/dashboard";
import { formatReading, readingUnit, type FarmDevice, type farmSnapshots } from "../data/dashboardSnapshot";
import { metricIcons } from "./dashboardIcons";

function searchText(value: string) {
   return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase(dashboard.initial.locale);
}

interface DashboardDevicesProps {
   devices: FarmDevice[];
   snapshots: ReturnType<typeof farmSnapshots>;
   sampleStart: number;
   onOpenMonitor: (scenario: DashboardScenario, cameraId?: string) => void;
}

export default function DashboardDevices({ devices, snapshots, sampleStart, onOpenMonitor }: DashboardDevicesProps) {
   const [query, setQuery] = useState("");
   const [sample, setSample] = useState(() => Math.floor((Date.now() - sampleStart) / dashboard.devices.refreshMs));
   useEffect(() => {
      const interval = window.setInterval(() => {
         if (!document.hidden) setSample(Math.floor((Date.now() - sampleStart) / dashboard.devices.refreshMs));
      }, dashboard.devices.refreshMs);
      return () => window.clearInterval(interval);
   }, [sampleStart]);

   const search = searchText(query.trim());
   const groups = new Map<string, FarmDevice[]>();
   for (const device of devices) {
      const type = dashboard.devices.types[device.kind];
      const zone = snapshots[type.scenario].zone;
      if (!searchText([device.name, device.id, zone, type.group].join(" ")).includes(search)) continue;
      const group = groups.get(type.group) ?? [];
      group.push(device);
      groups.set(type.group, group);
   }

   return <>
      <header className="farm-page-heading">
         <span className="farm-kicker">Infraestructura · Telemetría simulada</span>
         <h2>Dispositivos conectados</h2>
         <p>{devices.length} sensores en línea.</p>
      </header>
      <label className="farm-search farm-device-search"><Search size={16} aria-hidden="true" /><input type="search" value={query} onChange={event => setQuery(event.currentTarget.value)} placeholder="Nombre, ID o tipo" aria-label="Buscar dispositivos" /></label>
      {groups.size === 0 && <p className="farm-empty" role="status">{devices.length ? "No hay dispositivos que coincidan con la búsqueda." : "La escena no tiene sensores instalados."}</p>}
      <div className="farm-stack">
         {[...groups].map(([group, members]) => <section className="farm-stack farm-device-group" key={group}>
            <h3>{group}<small>{members.length}</small></h3>
            {members.map(device => {
               const type = dashboard.devices.types[device.kind];
               const reading = snapshots[type.scenario].readings.find(item => item.id === type.metric);
               const Icon = metricIcons[type.metric];
               const seed = [...device.id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 997, 0);
               const signal = type.signal - (seed + sample) % 7;
               return <button type="button" key={device.id} className="farm-link-card farm-device" onClick={() => onOpenMonitor(type.scenario, device.kind === "camera" ? device.id : undefined)}>
                  <span className="farm-icon-tile"><Icon size={17} aria-hidden="true" /></span>
                  <span>
                     <strong>{device.name}</strong>
                     <small className="farm-device-id">{device.id}</small>
                     <span className="farm-device-telemetry"><small className="farm-device-status">En línea</small><small><Signal size={13} aria-hidden="true" /> {signal} dBm</small><small>{formatReading(seed + sample)} paquetes</small></span>
                     {reading && <small>Última lectura · {formatReading(reading.value)} {readingUnit(reading)}</small>}
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
               </button>;
            })}
         </section>)}
      </div>
   </>;
}
