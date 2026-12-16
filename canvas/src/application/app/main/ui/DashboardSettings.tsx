import { dashboard, type DashboardScenario } from "../config/dashboard";
import { dashboardScenarios } from "../data/dashboardSnapshot";
import { scenarioIcons } from "./dashboardIcons";

interface DashboardSettingsProps {
   enabled: Record<DashboardScenario, boolean>;
   onChange: (category: DashboardScenario, enabled: boolean) => void;
}

export default function DashboardSettings({ enabled, onChange }: DashboardSettingsProps) {
   return <>
      <header className="farm-page-heading"><span className="farm-kicker">Preferencias</span><h2>Configuración</h2><p>Elegí qué tipos de eventos generan un aviso en la app.</p></header>
      <fieldset className="farm-setting-group farm-stack" data-tour-target="notification-settings">
         <legend>Notificaciones de alertas</legend>
         {dashboardScenarios.map(category => {
            const Icon = scenarioIcons[category];
            return <label className="farm-setting" key={category}>
               <span className="farm-icon-tile"><Icon size={17} aria-hidden="true" /></span>
               <span>{dashboard.alerts.categories[category].label}</span>
               <input type="checkbox" role="switch" checked={enabled[category]} onChange={event => onChange(category, event.currentTarget.checked)} />
               <span className="farm-switch-track" aria-hidden="true" />
            </label>;
         })}
      </fieldset>
      <p className="farm-caption">Los eventos de todas las categorías quedan disponibles en Alertas.</p>
   </>;
}
