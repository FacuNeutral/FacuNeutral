import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Activity, Bell, ChartNoAxesCombined, ChevronRight, LayoutDashboard, Moon, RadioTower, ScanLine, Settings, Sun } from "lucide-react";
import { dashboard, scenarioId, type DashboardScenario, type DashboardTheme } from "./config/dashboard";
import { dashboardScenarios, farmAlerts, farmSnapshots, type DashboardSnapshot, type DashboardTelemetry, type FarmAlert, type FarmDevice } from "./data/dashboardSnapshot";
import DashboardAlerts, { type AlertCategory, type AlertFilter } from "./ui/DashboardAlerts";
import DashboardDevices from "./ui/DashboardDevices";
import DashboardOverview from "./ui/DashboardOverview";
import DashboardReports from "./ui/DashboardReports";
import DashboardSettings from "./ui/DashboardSettings";
import SensorMonitor, { type ScenarioAction } from "./ui/SensorMonitor";
import PortraitWeather from "@/components/PortraitWeather";
import type { PortraitWeatherEvent } from "@/components/portraitWeatherEvents";
import farmerPortrait from "../../../assets/images/chat/farmer-profile-front-v1.png";
import "./styles/dashboard.css";

const navigation = [
   { id: "overview", label: "Inicio", icon: LayoutDashboard },
   { id: "monitor", label: "Monitoreo", icon: Activity },
   { id: "devices", label: "Dispositivos", icon: RadioTower },
   { id: "reports", label: "Reportes", icon: ChartNoAxesCombined },
   { id: "settings", label: "Configuración", icon: Settings },
] as const;
type Page = (typeof navigation)[number]["id"] | "profile" | "alerts";

const themeKey = "poultry-track:dashboard-theme";
const seenKey = "poultry-track:dashboard-seen";
const settingsKey = "poultry-track:dashboard-notifications";

function savedTheme(): DashboardTheme {
   try {
      const theme = localStorage.getItem(themeKey);
      if (theme === "light" || theme === "dark") return theme;
   } catch { /* Preferences are optional. */ }
   return dashboard.initial.theme;
}

function readPreference(key: string): unknown {
   try {
      return JSON.parse(localStorage.getItem(key) ?? "null");
   } catch { /* Preferences are optional. */ }
}

function savedSeen(): string[] {
   const saved = readPreference(seenKey) ?? readPreference("poultry-track:dashboard-reviewed");
   return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : [];
}

function savedNotificationSettings() {
   const enabled = Object.fromEntries(dashboardScenarios.map(scenario => [scenario, dashboard.alerts.categories[scenario].enabled])) as Record<DashboardScenario, boolean>;
   const saved = readPreference(settingsKey);
   if (saved && typeof saved === "object") {
      for (const [key, value] of Object.entries(saved)) {
         const category = scenarioId.safeParse(key);
         if (category.success && typeof value === "boolean") enabled[category.data] = value;
      }
   }
   return enabled;
}

function savePreference(key: string, value: string) {
   try { localStorage.setItem(key, value); } catch { /* Preferences are optional. */ }
}

interface FarmDashboardProps {
   snapshot: DashboardSnapshot;
   telemetry: DashboardTelemetry;
   scenario: DashboardScenario;
   step: string;
   visible: boolean;
   illustration: ReactNode;
   devices: FarmDevice[];
   weatherSnapshot: DashboardSnapshot;
   weather: ReactNode;
   headerWeather: ReactNode;
   weatherCondition: DashboardTelemetryWeather;
   weatherWind: "off" | "windy" | "gale";
   weatherHour: number;
   portraitEvent: PortraitWeatherEvent;
   renderCamera: (id?: string) => ReactNode;
   action?: ScenarioAction;
}

type DashboardTelemetryWeather = "clear" | "overcast" | "drizzle" | "rainy" | "hail" | "hailstorm";

function HeaderGust({ path }: { path: string }) {
   const [timing] = useState(() => ({ "--gust-duration": `${7 + Math.random() * 7}s`, "--gust-delay": `${-Math.random() * 12}s` }) as CSSProperties);
   return <g style={timing}><path className="portrait-weather-gust portrait-weather-gust-trail" d={path} pathLength="1" /><path className="portrait-weather-gust portrait-weather-gust-head" d={path} pathLength="1" /></g>;
}

export default function FarmDashboard({ snapshot, telemetry, scenario, step, visible, illustration, devices, weatherSnapshot, weather, weatherCondition, weatherWind, weatherHour, portraitEvent, renderCamera, action }: FarmDashboardProps) {
   const id = useId();
   const content = useRef<HTMLDivElement>(null);
   const headerEffects = useRef<HTMLDivElement>(null);
   const [weatherTiles, setWeatherTiles] = useState(1);
   const [headerSize, setHeaderSize] = useState({ width: 1, height: 1 });
   const [theme, setTheme] = useState(savedTheme);
   const [sampleStart] = useState(Date.now);
   const [profile, setProfile] = useState(() => {
      const saved = readPreference("poultry-track:operator-profile");
      const defaults = { name: dashboard.operator.name, role: dashboard.operator.role, email: "marina.lopez.granja@gmail.com" };
      if (!saved || typeof saved !== "object") return defaults;
      return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, typeof (saved as Record<string, unknown>)[key] === "string" ? (saved as Record<string, string>)[key] : value])) as typeof defaults;
   });
   const [profileDraft, setProfileDraft] = useState(profile);
   const [profileSaved, setProfileSaved] = useState(false);
   const [profileEditing, setProfileEditing] = useState(false);
   const [recoveryAction, setRecoveryAction] = useState<"password" | "pin" | null>(null);
   const [recoveryStatus, setRecoveryStatus] = useState("");
   const [page, setPage] = useState<Page>("overview");
   const [hiddenAlerts, setHiddenAlerts] = useState("");
   const [seen, setSeen] = useState(savedSeen);
   const [enabled, setEnabled] = useState(savedNotificationSettings);
   const [alertCategory, setAlertCategory] = useState<AlertCategory>("all");
   const [alertFilter, setAlertFilter] = useState<AlertFilter>("all");
   const [observed, setObserved] = useState<FarmAlert[]>([]);
   const previousConditions = useRef<string[]>([]);
   const eventSequence = useRef(0);
   const [monitor, setMonitor] = useState<{ selection: DashboardScenario; scope: string; cameraId?: string }>();
   const [reportMetric, setReportMetric] = useState(dashboard.reports[0].metric);
   const scope = scenario;
   const stageFocus = dashboard.stageFocus[scenario][step];
   const snapshots = farmSnapshots(scenario, snapshot, weatherSnapshot);
   const monitorSelection = monitor?.scope === scope ? monitor : undefined;
   const selected = monitorSelection?.selection ?? scenario;
   const eventSignature = JSON.stringify(farmAlerts(scenario, snapshot, telemetry, step));
   useEffect(() => {
      const conditions: FarmAlert[] = (JSON.parse(eventSignature) as FarmAlert[]).map(event => ({ ...event, id: `${event.id}:${event.severity}` }));
      const currentIds = conditions.map(event => event.id);
      const incoming = conditions.filter(event => !previousConditions.current.includes(event.id));
      previousConditions.current = currentIds;
      const priority = { info: 0, warning: 1, critical: 2 };
      const additions = incoming.sort((a, b) => priority[a.severity] - priority[b.severity]).map(event => ({ ...event, conditionId: event.id, id: `event:${sampleStart}:${++eventSequence.current}` }));
      setObserved(current => [...additions.reverse(), ...current.map(event => ({ ...event, active: event.active && currentIds.includes(event.conditionId!) }))]);
   }, [eventSignature, sampleStart]);
   const alerts = [
      ...observed,
      ...dashboard.alerts.history.map(alert => ({ ...alert, active: false })),
   ].map(alert => ({ ...alert, seen: alert.seen || seen.includes(alert.id) }));
   const unreadAlerts = alerts.filter(alert => !alert.seen && enabled[alert.scenario]);
   const latestAlert = alerts.find(alert => enabled[alert.scenario]);
   const urgentAlert = unreadAlerts.find(alert => alert.severity === "critical") ?? unreadAlerts.find(alert => alert.severity === "warning");
   const weatherTone = weatherCondition !== "clear" ? "rain" : weatherHour < 5 || weatherHour >= 20 ? "night" : weatherHour < 9 ? "dawn" : weatherHour >= 16.5 ? "sunset" : "day";
   const headerWind = weatherWind === "off" && scenario === "storm" ? "windy" : weatherWind;
   const style = {
      ...Object.fromEntries(Object.entries(dashboard.appearance[theme]).map(([name, value]) => ["--farm-" + name, value])),
      "--farm-motion": dashboard.appearance.motionMs + "ms",
   } as CSSProperties;

   useEffect(() => { savePreference(seenKey, JSON.stringify(seen)); }, [seen]);
   useEffect(() => {
      const element = headerEffects.current;
      if (!element) return;
      const observer = new ResizeObserver(([entry]) => {
         const { width, height } = entry.contentRect;
         if (height > 0) { setWeatherTiles(Math.ceil(width / (height * 2 * 180 / 210))); setHeaderSize({ width, height }); }
      });
      observer.observe(element);
      return () => observer.disconnect();
   }, []);
   const markSeen = useCallback((alertId: string) => {
      setSeen(current => current.includes(alertId) ? current : [...current, alertId]);
   }, []);

   function navigate(destination: Page, focusContent = true) {
      setPage(destination);
      setProfileSaved(false);
      setProfileEditing(false);
      setRecoveryAction(null);
      setRecoveryStatus("");
      setProfileDraft(profile);
      if (content.current) content.current.scrollTop = 0;
      if (focusContent) content.current?.focus({ preventScroll: true });
   }

   function selectMonitor(selection: DashboardScenario, cameraId?: string) {
      setMonitor({ selection, scope, cameraId });
   }

   function openMonitor(selection: DashboardScenario, cameraId?: string) {
      selectMonitor(selection, cameraId);
      navigate("monitor");
   }

   function openAlerts(category: AlertCategory = "all", focusContent = true) {
      setAlertCategory(category);
      setAlertFilter("all");
      navigate("alerts", focusContent);
   }

   function openStageFocus() {
      if (!stageFocus) return;
      if (stageFocus.page === "monitor") openMonitor(scenario);
      else if (stageFocus.page === "alerts") openAlerts(scenario);
      else navigate(stageFocus.page);
   }

   function openReports() {
      const metric = snapshot.readings.find(reading => dashboard.reports.some(report => report.metric === reading.id));
      setReportMetric(metric?.id ?? dashboard.reports[0].metric);
      navigate("reports");
   }

   function toggleTheme() {
      const next = theme === "dark" ? "light" : "dark";
      setTheme(next);
      savePreference(themeKey, next);
   }

   function changeNotification(category: DashboardScenario, notify: boolean) {
      const next = { ...enabled, [category]: notify };
      setEnabled(next);
      savePreference(settingsKey, JSON.stringify(next));
   }

   return <section className="farm-dashboard" style={style} data-theme={theme} data-farm-scenario={scenario} data-weather-tone={weatherTone} aria-label={dashboard.farm.name}>
      <header className="farm-header" data-alert={urgentAlert?.severity} data-weather={weatherCondition}>
         <div className="farm-header-effects" ref={headerEffects} data-wind={headerWind} aria-hidden="true">
            {Array.from({ length: weatherTiles }, (_, index) => <div className="farm-header-effect-tile" key={index}>
               <PortraitWeather event={weatherCondition === "hail" || weatherCondition === "hailstorm" ? "hail" : weatherCondition === "rainy" || weatherCondition === "drizzle" ? "rain" : "none"} />
               <PortraitWeather event={headerWind === "gale" ? "wind" : "wind-soft"} />
            </div>)}
            {headerWind !== "off" && <svg className="farm-header-gusts" viewBox={`0 0 ${headerSize.width} ${headerSize.height}`} fill="none" preserveAspectRatio="xMinYMin meet">
               <HeaderGust path={`M-30 ${headerSize.height * .22} C50 0 80 ${headerSize.height * .55} 130 ${headerSize.height * .3} C155 ${headerSize.height * .08} 115 0 112 ${headerSize.height * .2} S200 ${headerSize.height * .5} 300 ${headerSize.height * .15}`} />
               <HeaderGust path={`M${headerSize.width * .35 - 120} ${headerSize.height * .7} C${headerSize.width * .35 - 60} ${headerSize.height * .35} ${headerSize.width * .35 - 20} ${headerSize.height * .95} ${headerSize.width * .35 + 30} ${headerSize.height * .65} S${headerSize.width * .35 + 100} ${headerSize.height * .35} ${headerSize.width * .35 + 200} ${headerSize.height * .72}`} />
               <HeaderGust path={`M${headerSize.width - 310} ${headerSize.height * .48} C${headerSize.width - 230} ${headerSize.height * .85} ${headerSize.width - 180} ${headerSize.height * .1} ${headerSize.width - 120} ${headerSize.height * .35} S${headerSize.width - 55} ${headerSize.height * .75} ${headerSize.width + 30} ${headerSize.height * .45}`} />
            </svg>}
         </div>
         <span className="farm-header-gradient" key={`${weatherTone}:${weatherCondition}:${headerWind}`} aria-hidden="true" />
         <span className="farm-brand">
            <span className="farm-brand-mark"><img className="farm-brand-icon" src={`${import.meta.env.BASE_URL}brand/poultry-track-${theme === "dark" ? "white" : "black"}-small.png`} alt="" width={42} height={42} /></span>
            <span className="farm-brand-name">{dashboard.farm.name}</span>
         </span>
         <div className="farm-header-actions">
            <button type="button" className="farm-notifications" data-severity={unreadAlerts.length ? urgentAlert?.severity ?? "info" : undefined} aria-label={`Notificaciones${unreadAlerts.length ? `: ${unreadAlerts.length} sin leer` : ""}`} aria-current={page === "alerts" ? "page" : undefined} onClick={() => openAlerts()}>
               <Bell size={21} aria-hidden="true" />
               {unreadAlerts.length > 0 && <>{urgentAlert && <span className="farm-profile-trail" aria-hidden="true" />}<span className="farm-notification-count" aria-hidden="true">{unreadAlerts.length > 9 ? "+9" : unreadAlerts.length}</span></>}
            </button>
            <button type="button" className="farm-avatar" aria-label="Abrir perfil de la operadora" aria-current={page === "profile" ? "page" : undefined} onClick={() => navigate("profile")}><img src={farmerPortrait} alt="" /><span className="farm-profile-trail" aria-hidden="true" /></button>
         </div>
      </header>
      {latestAlert && !latestAlert.seen && hiddenAlerts !== latestAlert.id && <div className="farm-alert-bar" data-severity={latestAlert.severity}>
         <button type="button" className="farm-alert-summary" onClick={() => openAlerts(latestAlert.scenario)}><Bell size={15} aria-hidden="true" /><span role="status">{latestAlert.title}</span></button>
         <button type="button" className="farm-alert-hide" onClick={() => setHiddenAlerts(latestAlert.id)}>Cerrar</button>
      </div>}
      <div className="farm-layout">
         <nav className="farm-nav" aria-label="Navegación de la granja">
            {navigation.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-current={page === id ? "page" : undefined}
               data-stage-focus={stageFocus?.page === id} onClick={() => navigate(id, false)}>
               <span className="farm-nav-icon"><Icon size={18} aria-hidden="true" /></span>
               <span>{label}</span>
            </button>)}
         </nav>
         {stageFocus && <button type="button" className="farm-stage-focus" onClick={openStageFocus}>
            <ScanLine size={15} aria-hidden="true" /><span>En esta etapa</span><strong>{stageFocus.label}</strong><ChevronRight size={15} aria-hidden="true" />
         </button>}
         <div className="farm-scroll" ref={content} tabIndex={0} role="region" aria-label="Contenido de la aplicación">
            <div className="farm-content">
               {page === "overview" && <DashboardOverview active={scenario} snapshots={snapshots} recent={alerts[0]}
                  onOpenMonitor={openMonitor} onOpenAlerts={() => openAlerts()} onOpenReports={openReports} />}
               {page === "monitor" && <SensorMonitor active={scenario} snapshots={snapshots} selected={selected} onSelect={selectMonitor}
                  illustration={illustration} weather={weather} camera={selected === "entities" ? renderCamera(monitorSelection?.cameraId) : undefined} action={action} />}
               {page === "devices" && <DashboardDevices devices={devices} snapshots={snapshots} sampleStart={sampleStart} onOpenMonitor={openMonitor} />}
               {page === "alerts" && <DashboardAlerts alerts={alerts} category={alertCategory} filter={alertFilter} visible={visible}
                  onCategory={setAlertCategory} onFilter={setAlertFilter} onSeen={markSeen} onOpenMonitor={openMonitor} />}
               {page === "reports" && <DashboardReports key={reportMetric} active={scenario} snapshots={snapshots} initialMetric={reportMetric} />}
               {page === "settings" && <DashboardSettings enabled={enabled} onChange={changeNotification} />}
               {page === "profile" && <section className="farm-profile">
                  <div className="farm-profile-cover" aria-hidden="true" />
                  <div className="farm-profile-intro">
                     <div className="farm-profile-photo">
                        <img src={farmerPortrait} alt={`Foto de perfil de ${profile.name}`} />
                        <span className="farm-profile-trail" aria-hidden="true" />
                        <PortraitWeather event={portraitEvent} />
                     </div>
                     <div><h2>{profile.name}</h2><p>{profile.role}</p></div>
                  </div>
                  <form className="farm-profile-form" onSubmit={event => {
                     event.preventDefault();
                     setProfile(profileDraft);
                     savePreference("poultry-track:operator-profile", JSON.stringify(profileDraft));
                     setProfileSaved(true);
                     setProfileEditing(false);
                  }}>
                     <div className="farm-profile-heading"><div><h3>Información personal</h3><p>Los datos se guardan en este navegador.</p></div>{!profileEditing && <button type="button" className="farm-profile-edit" onClick={() => { setProfileDraft(profile); setProfileSaved(false); setProfileEditing(true); }}>Editar perfil</button>}</div>
                     {profileEditing ? <>
                        <label>Nombre<input required value={profileDraft.name} onChange={event => setProfileDraft({ ...profileDraft, name: event.target.value })} /></label>
                        <label>Cargo<input required value={profileDraft.role} onChange={event => setProfileDraft({ ...profileDraft, role: event.target.value })} /></label>
                     </> : <>
                        <div className="farm-profile-field"><span>Nombre</span><strong>{profile.name}</strong></div>
                        <div className="farm-profile-field"><span>Cargo</span><strong>{profile.role}</strong></div>
                     </>}
                     {profileEditing ? <label>Correo electrónico<input type="email" autoComplete="email" required value={profileDraft.email} onChange={event => setProfileDraft({ ...profileDraft, email: event.target.value })} /></label> :
                        <div className="farm-profile-field"><span>Correo electrónico</span><strong>{profile.email || "marina.lopez.granja@gmail.com"}</strong><small>Cuenta asociada con Google</small></div>}
                     <div className="farm-profile-save">{profileEditing && <><button type="submit">Guardar cambios</button><button type="button" className="farm-profile-cancel" onClick={() => { setProfileDraft(profile); setProfileEditing(false); }}>Cancelar</button></>}<span role="status">{profileSaved ? "Cambios guardados" : ""}</span></div>
                  </form>
                  <section className="farm-profile-security"><h3>Configuración del perfil</h3><div className="farm-profile-actions"><button type="button" onClick={toggleTheme}>{theme === "dark" ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />} {theme === "dark" ? "Activar tema claro" : "Activar tema oscuro"}<ChevronRight size={16} aria-hidden="true" /></button></div></section>
                  <section className="farm-profile-security" aria-labelledby={id + "-security"}>
                     <h3 id={id + "-security"}>Seguridad y recuperación</h3>
                     <p>Administrá el acceso a tu cuenta.</p>
                     <div className="farm-profile-actions">
                        <button type="button" onClick={() => { setRecoveryStatus(""); setRecoveryAction("password"); }}>Recuperar contraseña <ChevronRight size={16} aria-hidden="true" /></button>
                        <button type="button" onClick={() => { setRecoveryStatus(""); setRecoveryAction("pin"); }}>Cambiar PIN de seguridad <ChevronRight size={16} aria-hidden="true" /></button>
                     </div>
                     {recoveryAction === "password" && <div className="farm-profile-recovery"><p>Te enviaremos las instrucciones a <strong>{profile.email || "marina.lopez.granja@gmail.com"}</strong>.</p><button type="button" onClick={() => { setRecoveryAction(null); setRecoveryStatus("Instrucciones de recuperación enviadas."); }}>Enviar instrucciones</button><button type="button" onClick={() => setRecoveryAction(null)}>Cancelar</button></div>}
                     {recoveryAction === "pin" && <form className="farm-profile-recovery" onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget); if (data.get("pin") !== data.get("confirmPin")) { setRecoveryStatus("Los PIN no coinciden."); return; } setRecoveryAction(null); setRecoveryStatus("PIN de seguridad actualizado."); }}>
                        <label>Nuevo PIN<input name="pin" type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{4,6}" minLength={4} maxLength={6} required placeholder="Entre 4 y 6 dígitos" /></label>
                        <label>Confirmar PIN<input name="confirmPin" type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{4,6}" minLength={4} maxLength={6} required /></label>
                        <button type="submit">Guardar PIN</button><button type="button" onClick={() => { setRecoveryAction(null); setRecoveryStatus(""); }}>Cancelar</button>
                     </form>}
                     <p role="status">{recoveryStatus}</p>
                  </section>
               </section>}
            </div>
         </div>
      </div>
   </section>;
}
