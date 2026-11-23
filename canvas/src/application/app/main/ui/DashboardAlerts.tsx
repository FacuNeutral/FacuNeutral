import { useEffect, useRef } from "react";
import { ArrowUpRight, Bell, CircleCheck, TriangleAlert } from "lucide-react";
import { dashboard, type DashboardScenario } from "../config/dashboard";
import { dashboardScenarios, formatSampleTime, type FarmAlert } from "../data/dashboardSnapshot";

import LiveValue from "./LiveValue";

const filters = [["all", "Todas"], ["active", "Activas"], ["history", "Historial"]] as const;
export type AlertCategory = "all" | DashboardScenario;
export type AlertFilter = (typeof filters)[number][0];

interface DashboardAlertsProps {
   alerts: FarmAlert[];
   category: AlertCategory;
   filter: AlertFilter;
   visible: boolean;
   onCategory: (category: AlertCategory) => void;
   onFilter: (filter: AlertFilter) => void;
   onSeen: (id: string) => void;
   onOpenMonitor: (scenario: DashboardScenario) => void;
}

export default function DashboardAlerts({ alerts, category, filter, visible, onCategory, onFilter, onSeen, onOpenMonitor }: DashboardAlertsProps) {
   const entries = alerts.filter(alert => (category === "all" || alert.scenario === category) &&
      (filter === "all" || alert.active === (filter === "active")));
   return <>
      <header className="farm-page-heading"><span className="farm-kicker">Centro de actividad</span><h2>Alertas</h2><p>Condiciones activas e historial de la granja.</p></header>
      <div className="farm-alert-filters" data-tour-target="alert-filters">
         <div className="farm-segments" role="group" aria-label="Estado de las alertas">
            {filters.map(([id, label]) => <button type="button" key={id} aria-pressed={filter === id} onClick={() => onFilter(id)}>{label}</button>)}
         </div>
         <label className="farm-field">Categoría<select value={category} onChange={event => onCategory(event.currentTarget.value as AlertCategory)}>
            <option value="all">Todas las categorías</option>
            {dashboardScenarios.map(id => <option key={id} value={id}>{dashboard.alerts.categories[id].label}</option>)}
         </select></label>
      </div>
      <ul className="farm-stack farm-event-list" data-tour-target="alert-events" aria-label="Eventos de la granja">
         {entries.map(alert => <AlertEntry key={alert.id} alert={alert} visible={visible} onSeen={onSeen} onOpenMonitor={onOpenMonitor} />)}
      </ul>
      {entries.length === 0 && <p className="farm-empty" role="status"><CircleCheck size={18} aria-hidden="true" />{filter === "active" ? "No hay alertas activas para este filtro." : "No hay eventos para este filtro."}</p>}
   </>;
}

function AlertEntry({ alert, visible, onSeen, onOpenMonitor }: {
   alert: FarmAlert;
   visible: boolean;
   onSeen: (id: string) => void;
   onOpenMonitor: (scenario: DashboardScenario) => void;
}) {
   const title = useRef<HTMLHeadingElement>(null);
   const { id, seen } = alert;
   useEffect(() => {
      const element = title.current;
      if (!visible || seen || !element) return;
      const observer = new IntersectionObserver(([entry]) => {
         if (entry.intersectionRatio >= 0.5 && document.visibilityState === "visible") onSeen(id);
      }, { threshold: 0.5 });
      const observeWhenVisible = () => {
         observer.unobserve(element);
         if (document.visibilityState === "visible") observer.observe(element);
      };
      observeWhenVisible();
      document.addEventListener("visibilitychange", observeWhenVisible);
      return () => {
         observer.disconnect();
         document.removeEventListener("visibilitychange", observeWhenVisible);
      };
   }, [id, onSeen, seen, visible]);

   return <li className="farm-event" data-warning={alert.severity !== "info"} data-severity={alert.severity}>
      <span className="farm-icon-tile">{alert.severity !== "info" ? <TriangleAlert size={18} aria-hidden="true" /> : <Bell size={18} aria-hidden="true" />}</span>
      <div className="farm-event-content">
         <div className="farm-event-meta"><span>{dashboard.alerts.categories[alert.scenario].label}</span><span>{formatSampleTime(alert.minute)}</span></div>
         <h3 ref={title}>{alert.title}</h3>
         <p><LiveValue value={alert.detail} /></p>
         <div className="farm-event-tags">
            <span className="farm-badge" data-warning={alert.active}><LiveValue value={alert.active ? "Condición activa" : "Historial"} /></span>
         </div>
         <button type="button" className="farm-button" onClick={() => onOpenMonitor(alert.scenario)}>Ver monitor <ArrowUpRight size={14} aria-hidden="true" /></button>
      </div>
   </li>;
}
