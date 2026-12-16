import ActivityList from "./ActivityList";
import type { ActionKind, FarmAction } from "../data/useActionHistory";
import { type LucideIcon, BellRing, Container, Fan, PanelsTopLeft, RadioTower, ScanLine, SunMoon, UserRound, Video } from "lucide-react";
import { formatSampleTime } from "../data/dashboardSnapshot";

const icons = {
   camera: Video, scan: ScanLine, ventilation: Fan, window: PanelsTopLeft, alerts: BellRing,
   silo: Container, device: RadioTower, profile: UserRound, theme: SunMoon,
} satisfies Record<ActionKind, LucideIcon>;

export default function DashboardActions({ actions, onSelect, selectedId }: { actions: FarmAction[]; onSelect?: (id: number) => void; selectedId?: number }) {
   if (!actions.length) return <p className="farm-empty">Todavía no hay acciones.</p>;
   if (!onSelect) return <ActivityList items={actions} initialItem={actions.findIndex(action => action.id === selectedId)} label="acciones">
      {({ id, kind, title, area, minute, detail }) => {
         const Icon = icons[kind];
         return <li key={id} className="farm-activity-item" tabIndex={id === selectedId ? -1 : undefined} data-selected={id === selectedId}>
            <Icon size={17} aria-hidden="true" />
            <div><h3>{title}</h3><p>{area} · {detail}</p></div>
            <time>{formatSampleTime(minute)}</time>
         </li>;
      }}
   </ActivityList>;
   return <ul className="farm-stack farm-overview-links farm-action-list" aria-label="Acciones realizadas">
      {actions.map(({ id, kind, title, area, minute }) => {
         const Icon = icons[kind];
         const time = formatSampleTime(minute);
         return <li key={id}><button type="button" className="farm-link-card" onClick={() => onSelect(id)}>
            <span className="farm-icon-tile"><Icon size={17} aria-hidden="true" /></span>
            <span><strong>{title}</strong><small>{area}</small></span>
            <time dateTime={time}>{time}</time>
         </button></li>;
      })}
   </ul>;
}
