import { ActionContext, useActionHistory } from "./data/useActionHistory";
import DashboardActions from "./ui/DashboardActions";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { positionPointerGlow } from "@/main/components/ui/pointer-glow";
import { Bell, ChartNoAxesCombined, ChevronRight, Moon, RadioTower, ScanLine, Settings, SlidersHorizontal, Sun } from "lucide-react";
import { dashboard, scenarioId, type DashboardScenario, type DashboardTheme } from "./config/dashboard";
import { dashboardScenarios, dashboardSnapshot, alertTitle, farmAlerts, farmSnapshots, recoveredAlertScenarios, type DashboardSnapshot, type DashboardTelemetry, type FarmAlert, type FarmDevice, type ForecastPeriod } from "./data/dashboardSnapshot";
import DashboardAlerts, { type AlertCategory, type AlertFilter } from "./ui/DashboardAlerts";
import DashboardDevices from "./ui/DashboardDevices";
import DashboardOverview from "./ui/DashboardOverview";
import DashboardReports from "./ui/DashboardReports";
import DashboardSettings from "./ui/DashboardSettings";
import DashboardControl from "./ui/DashboardControl";
import { useFarmControls } from "./data/farmControls";
import SensorMonitor, { DashboardAreas, type ScenarioAction } from "./ui/SensorMonitor";
import type { CameraLighting } from "./ui/CameraThumbnail";
import PortraitWeather from "@/iagro/use-cases/components/PortraitWeather";
import type { PortraitWeatherEvent } from "@/iagro/use-cases/components/portraitWeatherEvents";
import farmerPortrait from "../assets/images/chat/farmer-profile-front-v1.png";
import LiveValue from "./ui/LiveValue";
import DashboardTour from "./ui/DashboardTour";
import type { TourEvent } from "./config/dashboardTour";
import "./styles/dashboard.css";

const navigation = [
   { id: "devices", label: "Dispositivos", icon: RadioTower },
   { id: "monitor", label: "Control", icon: SlidersHorizontal },
   { id: "overview", label: "Mi Granja", icon: null },
   { id: "reports", label: "Reportes", icon: ChartNoAxesCombined },
   { id: "settings", label: "Ajustes", icon: Settings },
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
   windowsOpenByDefault: boolean;
   weatherSnapshot: DashboardSnapshot;
   weather: ReactNode;
   headerWeather: ReactNode;
   weatherCondition: DashboardTelemetryWeather;
   weatherWind: "off" | "windy" | "gale";
   weatherHour: number;
   forecast?: ForecastPeriod[];
   cameraLighting: CameraLighting;
   portraitEvent: PortraitWeatherEvent;
   renderCamera: (id?: string) => ReactNode;
   startCameraScan?: () => void;
   action?: ScenarioAction;
   readTourSeconds?: () => number | undefined;
   readTourEvent?: (event: TourEvent) => boolean | undefined;
}

type DashboardTelemetryWeather = "clear" | "overcast" | "drizzle" | "rainy" | "hail" | "hailstorm";

function moveDashboardGlow(event: ReactPointerEvent<HTMLElement>) {
   if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
   const control = event.target.closest<HTMLElement>("button:enabled, .farm-setting");
   if (!control || !event.currentTarget.contains(control) || control.closest(".farm-nav")) return;
   positionPointerGlow(control, control.getBoundingClientRect(), event.clientX, event.clientY);
}

function HeaderGust({ path }: { path: string }) {
   const [timing] = useState(() => ({ "--gust-duration": `${7 + Math.random() * 7}s`, "--gust-delay": `${-Math.random() * 12}s` }) as CSSProperties);
   return <g style={timing}><path className="portrait-weather-gust portrait-weather-gust-trail" d={path} pathLength="1" /><path className="portrait-weather-gust portrait-weather-gust-head" d={path} pathLength="1" /></g>;
}

function NavigationIndicator({ page }: { page: Page }) {
   const indicator = useRef<HTMLSpanElement>(null);
   const [position, setPosition] = useState({ left: 0, visible: false });
   useLayoutEffect(() => {
      const nav = indicator.current?.parentElement;
      if (!nav) return;
      let preview: HTMLButtonElement | null = null;
      const update = () => {
         const active = preview ?? nav.querySelector<HTMLButtonElement>('button[aria-current="page"]');
         setPosition(previous => active
            ? { left: active.offsetLeft + active.offsetWidth / 2 - 16, visible: true }
            : { ...previous, visible: false });
      };
      const onPointerOver = (event: PointerEvent) => {
         if (event.pointerType !== "mouse") return;
         preview = (event.target as Element).closest("button");
         update();
      };
      const reset = () => { preview = null; update(); };
      nav.addEventListener("pointerover", onPointerOver);
      nav.addEventListener("pointerleave", reset);
      update();
      const observer = new ResizeObserver(update);
      observer.observe(nav);
      return () => {
         observer.disconnect();
         nav.removeEventListener("pointerover", onPointerOver);
         nav.removeEventListener("pointerleave", reset);
      };
   }, [page]);
   return <span ref={indicator} className="farm-nav-indicator" aria-hidden="true"
      style={{ transform: `translateX(${position.left}px)`, opacity: position.visible ? 1 : 0 }} />;
}

function NavigationSurface() {
   const id = useId();
   const surface = useRef<HTMLDivElement>(null);
   const [size, setSize] = useState({ width: 0, height: 0 });
   useEffect(() => {
      const element = surface.current;
      if (!element) return;
      const observer = new ResizeObserver(([entry]) => {
         setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
      });
      observer.observe(element);
      return () => observer.disconnect();
   }, []);
   const { width: w, height: h } = size;
   const c = w / 2;
   // The 31.2px arc is concentric with the 25.2px home circle, with a 6px rim.
   const arcX = Math.sqrt(31.2 ** 2 - 19.2 ** 2);
   const topEdge = `M0 28 H${c - 44} C${c - 34} 28 ${c - arcX - 6} 22 ${c - arcX} 14 A31.2 31.2 0 0 1 ${c + arcX} 14 C${c + arcX + 6} 22 ${c + 34} 28 ${c + 44} 28 H${w}`;
   const path = `${topEdge} V${h} H0 Z`;
   const mask = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="${path}" fill="white"/></svg>`)}")`;
   return <div className="farm-nav-surface" ref={surface} aria-hidden="true">
      {w > 0 && <>
         <span style={{ clipPath: `path("${path}")`, maskImage: mask, WebkitMaskImage: mask }} />
         <svg width="100%" height="100%">
            <defs>
               <linearGradient id={`${id}-rim`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop stopColor="white" stopOpacity=".1" />
                  <stop offset=".25" stopColor="white" stopOpacity=".22" />
                  <stop offset=".5" stopColor="white" stopOpacity=".48" />
                  <stop offset=".75" stopColor="white" stopOpacity=".22" />
                  <stop offset="1" stopColor="white" stopOpacity=".1" />
               </linearGradient>
            </defs>
            <path d={topEdge} fill="none" stroke={`url(#${id}-rim)`} />
         </svg>
      </>}
   </div>;
}

export default function FarmDashboard({ snapshot, telemetry, scenario, step, visible, illustration, devices, windowsOpenByDefault, weatherSnapshot, weather, headerWeather, weatherCondition, weatherWind, weatherHour, forecast, cameraLighting, portraitEvent, renderCamera, startCameraScan, action, readTourSeconds, readTourEvent }: FarmDashboardProps) {
   const id = useId();
   const content = useRef<HTMLDivElement>(null);
   const root = useRef<HTMLElement>(null);
   const scrollIndicator = useRef<HTMLSpanElement>(null);
   useLayoutEffect(() => {
      const scroll = content.current;
      const indicator = scrollIndicator.current;
      const body = scroll?.firstElementChild;
      if (!scroll || !indicator || !body) return;

      let hideTimeout: number | undefined;
      const updateIndicator = () => {
         const range = scroll.scrollHeight - scroll.clientHeight;
         const progress = range > 0 ? Math.max(0, Math.min(1, scroll.scrollTop / range)) : 0;
         indicator.hidden = range <= 0;
         indicator.style.setProperty("--farm-scroll-progress", `${progress * 100}%`);
      };
      const onScroll = () => {
         updateIndicator();
         if (indicator.hidden) return;
         indicator.dataset.visible = "true";
         window.clearTimeout(hideTimeout);
         hideTimeout = window.setTimeout(() => {
            delete indicator.dataset.visible;
         }, 1000);
      };
      const observer = new ResizeObserver(updateIndicator);
      observer.observe(scroll);
      observer.observe(body);
      scroll.addEventListener("scroll", onScroll, { passive: true });
      updateIndicator();

      return () => {
         observer.disconnect();
         scroll.removeEventListener("scroll", onScroll);
         window.clearTimeout(hideTimeout);
      };
   }, []);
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
   const [seen, setSeen] = useState(savedSeen);
   const [enabled, setEnabled] = useState(savedNotificationSettings);
   const [alertCategory, setAlertCategory] = useState<AlertCategory>("all");
   const [alertFilter, setAlertFilter] = useState<AlertFilter>("all");
   const [observed, setObserved] = useState<FarmAlert[]>(() => dashboard.alerts.history.map((alert, index) => {
      // Spread the sample history over previous days without changing its configured times.
      const date = new Date(sampleStart);
      date.setDate(date.getDate() - (1 + index * 2));
      date.setHours(0, alert.minute, 0, 0);
      return { ...alert, title: alertTitle(alert.title, alert.scenario), active: false, recordedAt: date.getTime() };
   }));
   const previousConditions = useRef<string[]>([]);
   const previousScenario = useRef(scenario);
   const eventSequence = useRef(0);
   const [monitorSelection, setMonitor] = useState<{ selection: DashboardScenario; cameraId?: string }>();
   const { actions, record } = useActionHistory(snapshot.sampleMinute);
   const actionsHeading = useRef<HTMLHeadingElement>(null);
   const [activityTarget, setActivityTarget] = useState<{ alertId: string } | { actionId?: number }>();
   useLayoutEffect(() => {
      if (page !== "alerts" || !activityTarget || !content.current) return;
      const target = content.current.querySelector<HTMLElement>('.farm-activity-item[data-selected="true"]')
         ?? ("alertId" in activityTarget ? null : actionsHeading.current);
      if (!target) return;
      target.focus({ preventScroll: true });
      content.current.scrollTop += target.getBoundingClientRect().top - content.current.getBoundingClientRect().top - 16;
   }, [page, activityTarget]);
   const thresholds = useFarmControls(state => state.thresholds);
   const siloNames = useFarmControls(state => state.siloNames);
   const siloImportance = useFarmControls(state => state.siloImportance);
   const ventilationOverride = useFarmControls(state => state.ventilation);
   const motionAlerts = useFarmControls(state => state.motionAlerts);
   const stageFocus = dashboard.stageFocus[scenario][step];
   const snapshots = farmSnapshots(scenario, snapshot, weatherSnapshot, thresholds, telemetry.sample);
   if (telemetry.silos?.length && scenario !== "supplies") snapshots.supplies = dashboardSnapshot("supplies", "", telemetry, thresholds);
   snapshots.supplies.readings = snapshots.supplies.readings.map(reading => {
      const { silo } = reading;
      if (!silo) return reading;
      const name = siloNames[silo.id];
      const important = siloImportance[silo.id];
      return { ...reading, silo: {
         ...silo,
         name: typeof name === "string" ? name : silo.name,
         important: typeof important === "boolean" ? important : silo.important,
      } };
   });
   if (ventilationOverride !== null && scenario !== "air-quality") snapshots["air-quality"] = dashboardSnapshot("air-quality", step, telemetry, thresholds);
   const selected = monitorSelection?.selection ?? "system";
   const eventSignature = JSON.stringify(farmAlerts(scenario, snapshot, telemetry, step, thresholds));
   const recoverySignature = JSON.stringify(recoveredAlertScenarios(scenario, telemetry, thresholds));
   useEffect(() => {
      const scenarioChanged = previousScenario.current !== scenario;
      previousScenario.current = scenario;
      const recovered = JSON.parse(recoverySignature) as DashboardScenario[];
      const conditions: FarmAlert[] = (JSON.parse(eventSignature) as FarmAlert[]).map(event => ({ ...event, id: `${event.id}:${event.severity}` }));
      const currentIds = conditions.map(event => event.id);
      const incoming = conditions.filter(event => scenarioChanged || !previousConditions.current.includes(event.id));
      previousConditions.current = currentIds;
      const priority = { info: 0, warning: 1, critical: 2 };
      const recordedAt = Date.now();
      const additions = incoming.sort((a, b) => priority[a.severity] - priority[b.severity]).map(event => ({
         ...event, conditionId: event.id, id: `event:${sampleStart}:${++eventSequence.current}`, recordedAt,
      }));
      setObserved(current => [...additions.reverse(), ...current.map(event => scenarioChanged ? { ...event, seen: true, active: false } : event)].map(event => {
         const resolved = event.resolved || (event.conditionId?.startsWith("air:temperature:")
            ? !currentIds.includes(event.conditionId)
            : event.severity !== "info" && recovered.includes(event.scenario));
         return { ...event, resolved, active: !resolved && event.active && currentIds.includes(event.conditionId!) };
      }));
   }, [eventSignature, recoverySignature, sampleStart, scenario]);
   const alerts: FarmAlert[] = [...motionAlerts, ...observed].map(alert => ({ ...alert, seen: alert.seen || seen.includes(alert.id) }));
   alerts.sort((a, b) => (b.recordedAt ?? 0) - (a.recordedAt ?? 0));
   const unreadAlerts = alerts.filter(alert => !alert.seen && !alert.resolved && enabled[alert.scenario]);
   const latestAlert = unreadAlerts[0];
   const urgentAlert = unreadAlerts.find(alert => alert.severity === "critical") ?? unreadAlerts.find(alert => alert.severity === "warning");
   const pendingProblems = unreadAlerts.filter(alert => alert.severity === "warning" || alert.severity === "critical");
   const weatherTone = weatherCondition !== "clear" ? "rain" : weatherHour < 5 || weatherHour >= 20 ? "night" : weatherHour < 9 ? "dawn" : weatherHour >= 16.5 ? "sunset" : "day";
   const headerWind = weatherWind === "off" && scenario === "storm" ? "windy" : weatherWind;
   const style = {
      ...Object.fromEntries(Object.entries(dashboard.appearance[theme]).map(([name, value]) => ["--farm-" + name, value])),
      "--farm-motion": dashboard.appearance.motionMs + "ms",
      "--farm-data-motion": dashboard.appearance.dataMotionMs + "ms",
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
   const markSeenFromPanel = useCallback((alertId: string) => {
      if (!root.current?.dataset.tourCue) markSeen(alertId);
   }, [markSeen]);

   function navigate(destination: Page, focusContent = true) {
      setPage(destination);
      setProfileSaved(false);
      setProfileEditing(false);
      setRecoveryAction(null);
      setRecoveryStatus("");
      setProfileDraft(profile);
      if (content.current) content.current.scrollTop = 0;
      if (focusContent && !root.current?.dataset.tourActing) content.current?.focus({ preventScroll: true });
   }

   function selectMonitor(selection: DashboardScenario, cameraId?: string) {
      setMonitor({ selection, cameraId });
   }

   function openMonitor(selection: DashboardScenario, cameraId?: string) {
      selectMonitor(selection, cameraId);
      navigate("overview");
   }

   function reviewPanel(selection: DashboardScenario) {
      const reviewed = pendingProblems.filter(alert => alert.scenario === selection).map(alert => alert.id);
      if (!root.current?.dataset.tourActing) setSeen(current => [...new Set([...current, ...reviewed])]);
      openMonitor(selection);
   }

   function openAlerts(category: AlertCategory = "all", target?: typeof activityTarget) {
      setActivityTarget(target);
      setAlertCategory(category);
      setAlertFilter("all");
      navigate("alerts");
   }

   function openStageFocus() {
      if (!stageFocus) return;
      if (stageFocus.page === "monitor") openMonitor(scenario);
      else if (stageFocus.page === "alerts") openAlerts(scenario);
      else navigate(stageFocus.page);
   }

   function toggleTheme() {
      const next = theme === "dark" ? "light" : "dark";
      setTheme(next);
      record("theme", next === "dark" ? "Tema oscuro" : "Tema claro", "Se cambió la apariencia de la aplicación.");
      savePreference(themeKey, next);
   }

   function changeNotification(category: DashboardScenario, notify: boolean) {
      const next = { ...enabled, [category]: notify };
      setEnabled(next);
      record("alerts", `${notify ? "Avisos activados" : "Avisos desactivados"} · ${dashboard.alerts.categories[category].label}`, "Se actualizaron las preferencias de notificaciones.");
      savePreference(settingsKey, JSON.stringify(next));
   }

   return <section ref={root} className="farm-dashboard" style={style} data-theme={theme} data-farm-scenario={scenario} data-weather-tone={weatherTone} aria-label={dashboard.farm.name}
      onPointerOver={moveDashboardGlow} onPointerMove={moveDashboardGlow}>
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
         {headerWeather}
         <div className="farm-header-actions">
            <button type="button" className="farm-notifications" data-tour-target="header-alerts" data-tour-click="true" data-severity={unreadAlerts.length ? urgentAlert?.severity ?? "info" : undefined} aria-label={`Notificaciones${unreadAlerts.length ? `: ${unreadAlerts.length} sin leer` : ""}`} aria-current={page === "alerts" ? "page" : undefined} onClick={() => openAlerts()}>
               <Bell size={21} aria-hidden="true" />
               {unreadAlerts.length > 0 && <>{urgentAlert && <span className="farm-profile-trail" aria-hidden="true" />}<span className="farm-notification-count" aria-hidden="true"><LiveValue value={unreadAlerts.length > 9 ? "+9" : unreadAlerts.length} /></span></>}
            </button>
            <button type="button" className="farm-avatar" data-tour-target="header-profile" data-tour-click="true" aria-label="Abrir perfil de la operadora" aria-current={page === "profile" ? "page" : undefined} onClick={() => navigate("profile")}><img src={farmerPortrait} alt="" /><span className="farm-profile-trail" aria-hidden="true" /></button>
         </div>
      </header>
      {page === "overview" && latestAlert && !latestAlert.seen && <div className="farm-alert-bar" data-severity={latestAlert.severity}>
         <button type="button" className="farm-alert-summary" onClick={() => openAlerts(latestAlert.scenario, { alertId: latestAlert.id })}><Bell size={15} aria-hidden="true" /><span role="status">{latestAlert.title}</span></button>
         <button type="button" className="farm-alert-hide" onClick={() => markSeen(latestAlert.id)}>Cerrar</button>
      </div>}
      <div className="farm-layout">
         <nav className="farm-nav" data-tour-nav data-severity={urgentAlert?.severity} aria-label="Navegación de la granja">
            <NavigationSurface />
            {navigation.map(({ id, label, icon: Icon }) => <button type="button" key={id} data-tour-target={`nav-${id}`} data-tour-click="true" aria-current={page === id ? "page" : undefined}
               className={id === "overview" ? "farm-nav-home" : undefined} aria-label={id === "overview" ? label : undefined}
               data-stage-focus={(stageFocus?.page === "monitor" ? "overview" : stageFocus?.page) === id} onClick={() => { if (id === "overview") selectMonitor("system"); navigate(id, false); }}>
               {id === "overview" ? <>
                  <span className="farm-nav-home-circle"><img src={`${import.meta.env.BASE_URL}brand/poultry-track-${theme === "dark" ? "white" : "black"}-small.png`} alt="" width={36} height={36} /><span className="farm-profile-trail" aria-hidden="true" /></span>
                  <span className="farm-nav-home-label">{label}</span>
               </> : <>
                  <span className="farm-nav-icon">{Icon && <Icon size={18} aria-hidden="true" />}</span>
                  <span>{label}</span>
               </>}
            </button>)}
            <NavigationIndicator page={page} />
         </nav>
         {stageFocus && <button type="button" className="farm-stage-focus" onClick={openStageFocus}>
            <ScanLine size={15} aria-hidden="true" /><span>En esta etapa</span><strong><LiveValue value={stageFocus.label} /></strong><ChevronRight size={15} aria-hidden="true" />
         </button>}
         <div className="farm-scroll" ref={content} tabIndex={0} role="region" aria-label="Contenido de la aplicación">
            <ActionContext.Provider value={record}>
            <div className="farm-content" data-tour-page={page} data-tour-area={page === "overview" ? selected : undefined}>
               {page === "overview" && <>
                  <DashboardAreas selected={selected} onSelect={selection => { selectMonitor(selection); }} />
                  {selected === "system" ? <DashboardOverview active={scenario} snapshots={snapshots} recent={actions.slice(0, 4)} forecast={forecast}
                     onOpenMonitor={reviewPanel} onOpenActions={actionId => openAlerts("all", { actionId })} />
                     : selected === "entities" ? renderCamera(monitorSelection?.cameraId)
                     : <SensorMonitor active={scenario} snapshots={snapshots} selected={selected} cameraLighting={cameraLighting}
                        illustration={illustration} weather={weather} action={action} />}
               </>}
               {page === "monitor" && <DashboardControl devices={devices} supplies={snapshots.supplies.readings} ventilationStatus={telemetry.ventilation}
                  onScan={startCameraScan && (() => { openMonitor("entities"); startCameraScan(); record("scan", "Uso del escáner", "Se inició un escaneo infrarrojo desde Control."); })} />}
               {page === "devices" && <DashboardDevices clockMinute={snapshot.sampleMinute} devices={devices} sampleStart={sampleStart} onOpenMonitor={openMonitor} windowsOpenByDefault={windowsOpenByDefault}
                  ventilating={telemetry.ventilation?.mode === "manual" || telemetry.ventilation?.mode === "automatic"} />}
               {page === "alerts" && <DashboardAlerts alerts={alerts} category={alertCategory} filter={alertFilter} visible={visible}
                  selectedId={activityTarget && "alertId" in activityTarget ? activityTarget.alertId : undefined}
                  onCategory={setAlertCategory} onFilter={setAlertFilter} onSeen={markSeenFromPanel} onOpenMonitor={openMonitor} />}
               {page === "alerts" && <section className="farm-actions">
                  <header className="farm-page-heading"><h2 ref={actionsHeading} tabIndex={-1}>Acciones</h2></header>
                  <DashboardActions actions={actions} selectedId={activityTarget && "actionId" in activityTarget ? activityTarget.actionId : undefined} />
               </section>}
               {page === "reports" && <DashboardReports active={scenario} snapshots={snapshots} />}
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
                  <form className="farm-profile-form" data-tour-target="profile-details" onSubmit={event => {
                     event.preventDefault();
                     if (JSON.stringify(profile) !== JSON.stringify(profileDraft)) record("profile", "Perfil actualizado", "Se guardaron los datos de la operadora.");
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
                  <section className="farm-profile-security" data-tour-target="profile-security" aria-labelledby={id + "-security"}>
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
            </ActionContext.Provider>
         </div>
         <span className="farm-scroll-indicator" ref={scrollIndicator} aria-hidden="true" />
      </div>
      <DashboardTour scenario={scenario} step={step} visible={visible} scroll={content}
         readSceneSeconds={readTourSeconds} readSceneEvent={readTourEvent} />
   </section>;
}
