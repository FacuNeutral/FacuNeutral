import { CloudSun, Clock3, ScanEye, SlidersHorizontal } from "lucide-react";
import story from "../data/environment-story.json";
import { type ControlId, type ControlProfile } from "../data/scenarioControls";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { WEATHER_MODES, WEATHER_SETTINGS } from "../environment/weather/weatherMode";
import "./scenario-control-tools.css";

export default function ScenarioControlTools() {
   const { database, loaded, status, select, patch, save, load } = useScenarioControls();
   const profile = database.profiles[database.selected];
   const update = (value: Partial<ControlProfile>) => patch(database.selected, value);
   const minutes = Math.round(profile.hour * 60);
   const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
   return <section className="scenario-tools" aria-label="Herramientas de escenarios">
      <div className="scenario-tools-heading"><SlidersHorizontal size={18} /><div><h3>Control de escenarios</h3><p>Ajustes de prueba · Vista en tiempo real</p></div></div>
      <fieldset disabled={!loaded}>
         <label>Perfil de ajustes<select aria-label="Perfil de ajustes" value={database.selected} onChange={event => select(event.target.value as ControlId)}>
            <option value="general">General</option>{story.scenarios.map(scenario => <option key={scenario.id} value={scenario.id}>{scenario.name}</option>)}
         </select></label>
         <p className="scenario-tools-hint">Cada perfil conserva su última configuración.</p>
         <div className="scenario-tools-group"><h4><CloudSun size={16} />Factores de clima</h4>
            <label>Clima<select value={profile.weather} onChange={event => update({ weather: event.target.value as ControlProfile["weather"] })}>{WEATHER_MODES.map(mode => <option key={mode} value={mode}>{WEATHER_SETTINGS[mode].label}</option>)}</select></label>
            <label>Viento<select value={profile.windMode} onChange={event => update({ windMode: event.target.value as ControlProfile["windMode"] })}><option value="off">Sin viento</option><option value="windy">Ventoso</option><option value="gale">Muy ventoso</option></select></label>
            <label>Niebla <output>{Math.round(profile.fog * 100)}%</output><input aria-label="Niebla" type="range" min="0" max="1" step="0.05" value={profile.fog} onChange={event => update({ fog: +event.target.value })} /></label>
         </div>
         <div className="scenario-tools-group"><h4><Clock3 size={16} />Hora del día</h4>
            <label>Hora simulada <output>{time}</output><input aria-label="Hora simulada" type="range" min="0" max="23.75" step="0.25" value={profile.hour} onChange={event => update({ hour: +event.target.value })} /></label>
         </div>
         <div className="scenario-tools-group"><h4><ScanEye size={16} />Cámaras infrarrojas</h4>
            <label>Visión infrarroja<select value={profile.infrared} onChange={event => update({ infrared: event.target.value as ControlProfile["infrared"] })}><option value="off">Desactivada</option><option value="scanning">Escaneando</option><option value="result">Resultado térmico</option></select></label>
            <label>Duración de escaneo <output>{profile.scanDuration.toFixed(1)} s</output><input aria-label="Duración de escaneo" type="range" min="0.5" max="20" step="0.5" value={profile.scanDuration} onChange={event => update({ scanDuration: +event.target.value })} /></label>
            <label>Velocidad de escaneo <output>{profile.scanSpeed.toFixed(2)}×</output><input aria-label="Velocidad de escaneo" type="range" min="0.25" max="4" step="0.25" value={profile.scanSpeed} onChange={event => update({ scanSpeed: +event.target.value })} /></label>
            <label className="scenario-tools-check"><input type="checkbox" checked={profile.cameraMotion} onChange={event => update({ cameraMotion: event.target.checked })} />Movimiento de cámaras</label>
         </div>
      </fieldset>
      <div className="scenario-tools-status" role="status">{status === "loading" ? "Cargando ajustes…" : status === "saving" ? "Guardando…" : status === "saved" ? "Configuración guardada en JSON" : status === "readonly" ? "Configuración del proyecto" : "No se pudo cargar o guardar la configuración."}</div>
      {status === "error" && <button className="scenario-tools-retry" onClick={() => void (loaded ? save() : load())}>{loaded ? "Reintentar guardado" : "Reintentar carga"}</button>}
   </section>;
}
