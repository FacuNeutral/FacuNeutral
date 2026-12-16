import ActivityList from "./ActivityList";
import { useEffect, useRef } from "react";
import { ArrowUpRight, Bell, CircleCheck, TriangleAlert } from "lucide-react";
import { dashboard, type DashboardScenario } from "../config/dashboard";
import { dashboardScenarios, formatSampleTime, type FarmAlert } from "../data/dashboardSnapshot";

import LiveValue from "./LiveValue";

const filters = [["today", "Hoy"], ["week", "Última semana"], ["all", "Todas"]] as const;
const dateFormat = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit" });
export type AlertCategory = "all" | DashboardScenario;
export type AlertFilter = (typeof filters)[number][0];

interface DashboardAlertsProps {
   selectedId?: string;
   alerts: FarmAlert[];
   category: AlertCategory;
   filter: AlertFilter;
   visible: boolean;
   onCategory: (category: AlertCategory) => void;
   onFilter: (filter: AlertFilter) => void;
   onSeen: (id: string) => void;
   onOpenMonitor: (scenario: DashboardScenario) => void;
}

export default function DashboardAlerts({ alerts, selectedId, category, filter, visible, onCategory, onFilter, onSeen, onOpenMonitor }: DashboardAlertsProps) {
   const start = new Date();
   start.setHours(0, 0, 0, 0);
   if (filter === "week") start.setDate(start.getDate() - 6);
   const entries = alerts.filter(alert => (category === "all" || alert.scenario === category) &&
      (filter === "all" || (alert.recordedAt ?? 0) >= start.getTime()));
   return <>
      <header className="farm-page-heading"><span className="farm-kicker">Centro de actividad</span><h2>Alertas</h2><p>De más recientes a más antiguas.</p></header>
      <div className="farm-alert-filters" data-tour-target="alert-filters">
         <div className="farm-segments" role="group" aria-label="Fecha de las alertas">
            {filters.map(([id, label]) => <button type="button" key={id} aria-pressed={filter === id} onClick={() => onFilter(id)}>{label}</button>)}
         </div>
         <label className="farm-field">Categoría<select value={category} onChange={event => onCategory(event.currentTarget.value as AlertCategory)}>
            <option value="all">Todas las categorías</option>
            {dashboardScenarios.map(id => <option key={id} value={id}>{dashboard.alerts.categories[id].label}</option>)}
         </select></label>
      </div>
      <ActivityList key={`${category}:${filter}`} items={entries} label="alertas" target="alert-events" initialItem={entries.findIndex(alert => alert.id === selectedId)}>
         {alert => <AlertEntry key={alert.id} alert={alert} selected={alert.id === selectedId} visible={visible} onSeen={onSeen} onOpenMonitor={onOpenMonitor} />}
      </ActivityList>
      {entries.length === 0 && <p className="farm-empty" role="status"><CircleCheck size={18} aria-hidden="true" />No hay alertas para este filtro.</p>}
   </>;
}

function AlertEntry({ alert, selected, visible, onSeen, onOpenMonitor }: {
   selected: boolean;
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

   const Icon = alert.severity === "info" ? Bell : TriangleAlert;
   return <li className="farm-activity-item" data-severity={alert.severity} data-selected={selected} tabIndex={selected ? -1 : undefined}>
      <Icon size={17} aria-hidden="true" />
      <div>
         <h3 ref={title}>{alert.title}</h3>
         <p><LiveValue value={alert.detail} /></p>
         <button type="button" onClick={() => onOpenMonitor(alert.scenario)} aria-label={`Ver monitor de ${dashboard.alerts.categories[alert.scenario].label}`}>
            {dashboard.alerts.categories[alert.scenario].label} <ArrowUpRight size={12} aria-hidden="true" />
         </button>
      </div>
      <time>{alert.recordedAt && <span>{dateFormat.format(alert.recordedAt)}</span>}{formatSampleTime(alert.minute)}</time>
   </li>;
}
