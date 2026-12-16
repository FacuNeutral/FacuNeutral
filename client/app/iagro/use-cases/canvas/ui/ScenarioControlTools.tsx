import { CloudSun, Clock3, ScanEye, SlidersHorizontal, MessageCircle } from "lucide-react";
import { PORTRAIT_WEATHER } from "@/iagro/use-cases/components/portraitWeatherEvents";
import { DEFAULT_PORTRAIT_TINT_COLORS, PORTRAIT_TINTS, type PortraitTintColor } from "@/iagro/use-cases/components/portraitTint";
import { scenarioPortrait, type PortraitDatabase } from "../data/portraitAnimations";
import story from "../data/environment-story.json";
import { type ControlId, type ControlProfile } from "../data/scenarioControls";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { useStages } from "../state/stagesStore";
import { WEATHER_MODES, WEATHER_SETTINGS } from "../environment/weather/weatherMode";
import "./scenario-control-tools.css";
import { useState } from "react";
import StageEditor from "./StageEditor";

export default function ScenarioControlTools({ portraitDatabase }: { portraitDatabase: PortraitDatabase }) {
   const [section, setSection] = useState("scenario");
   const { database, loaded, status, select, patch, save, load } = useScenarioControls();
   const profile = database.profiles[database.selected];
   const portrait = scenarioPortrait(portraitDatabase, profile.portraitCharacter, profile.portraitAnimation);
   const tintColors = profile.portraitTintColors ?? DEFAULT_PORTRAIT_TINT_COLORS;
   const update = (value: Partial<ControlProfile>) => patch(database.selected, value);
   const updatePortraitEvent = (portraitEvent: ControlProfile["portraitEvent"]) => {
      update({ portraitEvent });
      const state = useStages.getState();
      if (state.active.scenario !== database.selected) return;
      const stage = state.database.scenarios[database.selected].find(entry => entry.id === state.active.stage);
      if (!stage?.scene) return;
      const overrides = "portraitEvent" in stage.overrides ? { ...stage.overrides, portraitEvent } : stage.overrides;
      const events = stage.events.map(event => event.kind === "environment" && event.at <= state.elapsed && "portraitEvent" in event.values
         ? { ...event, values: { ...event.values, portraitEvent } } : event);
      if (overrides !== stage.overrides || events.some((event, index) => event !== stage.events[index])) {
         state.patch(database.selected, stage.id, { overrides, events });
      }
   };
   const minutes = Math.round(profile.hour * 60);
   const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
   return <section className="scenario-tools" aria-label="Herramientas de escenarios">
      <div className="scenario-tools-heading"><SlidersHorizontal size={18} /><div><h3>Control de escenarios</h3><p>Ajustes de prueba · Vista en tiempo real</p></div></div>
      <fieldset disabled={!loaded}>
         <label>Perfil de ajustes<select aria-label="Perfil de ajustes" value={database.selected} onChange={event => select(event.target.value as ControlId)}>
            <option value="general">General</option>{story.scenarios.map(scenario => <option key={scenario.id} value={scenario.id}>{scenario.name}</option>)}
         </select></label>
         <div className="stage-tabs" role="tablist" aria-label="Modo de control"><button role="tab" aria-selected={section === "scenario"} onClick={() => setSection("scenario")}>Escenario</button><button role="tab" aria-selected={section === "stage"} onClick={() => setSection("stage")}>Edición de etapa</button></div>
         <p className="scenario-tools-hint">{section === "scenario" ? "Propiedades generales que heredan las etapas." : "Sucesos y ajustes de la etapa seleccionada."}</p>
         {section === "scenario" ? <>
         <div className="scenario-tools-group"><h4>Pantalla de la app</h4>
            <label>Reflejo de pantalla <output>{Math.round(profile.screenReflection * 100)}%</output><input aria-label="Reflejo de pantalla" type="range" min="0" max="1" step="0.05" value={profile.screenReflection} onChange={event => update({ screenReflection: +event.target.value })} /></label>
            <p className="scenario-tools-hint">Se adapta a la hora y el clima. 0% desactiva el reflejo.</p>
         </div>
         <div className="scenario-tools-group"><h4><MessageCircle size={16} />Personaje del chat</h4>
            <p className="scenario-tools-hint">Se aplica al perfil seleccionado y se guarda automáticamente para este escenario.</p>
            <label>Personaje<select aria-label="Personaje" value={portrait.character.id} onChange={event => update({ portraitCharacter: event.target.value, portraitAnimation: "cycle" })}>{portraitDatabase.characters.map(character => <option key={character.id} value={character.id}>{character.name}</option>)}</select></label>
            <p className="scenario-tools-hint">Elige un personaje para ver sus animaciones en la lista siguiente.</p>
            <label>Animación del chat<select aria-label="Animación del chat" value={portrait.animation} onChange={event => update({ portraitAnimation: event.target.value })}>
               <option value="cycle">Ciclo completo</option><option value="none">Sin animación</option>
               {portrait.character.clips.map(clip => <option key={clip.id} value={clip.id}>{clip.name}</option>)}
            </select></label>
            <label>Evento del chat<select aria-label="Evento del chat" value={profile.portraitEvent} onChange={event => updatePortraitEvent(event.target.value as ControlProfile["portraitEvent"])}>{Object.entries(PORTRAIT_WEATHER).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label>Filtro del personaje<select aria-label="Filtro del personaje" value={profile.portraitTint} onChange={event => update({ portraitTint: event.target.value as ControlProfile["portraitTint"] })}>{Object.entries(PORTRAIT_TINTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label>Intensidad del filtro <output>{Math.round(profile.portraitTintIntensity * 100)}%</output><input aria-label="Intensidad del filtro" type="range" min="0" max="1" step="0.05" value={profile.portraitTintIntensity} disabled={profile.portraitTint === "day"} onChange={event => update({ portraitTintIntensity: +event.target.value })} /></label>
            <p className="scenario-tools-hint">Automático sigue la hora y el clima simulados. El tono nublado también se usa con lluvia o granizo; 0% desactiva el filtro.</p>
            <div className="scenario-tint-colors" role="group" aria-label="Colores del filtro">
               {([ ["morning", "Mañana"], ["evening", "Tarde"], ["night", "Noche"], ["cloudy", "Nublado, lluvia y granizo"] ] as [PortraitTintColor, string][]).map(([phase, label]) => <label key={phase}>{label}<input aria-label={`Color del filtro: ${label}`} type="color" value={tintColors[phase]} onChange={event => update({ portraitTintColors: { ...tintColors, [phase]: event.target.value } })} /></label>)}
            </div>
         </div>
         <div className="scenario-tools-group"><h4><CloudSun size={16} />Factores de clima</h4>
            <label>Clima<select value={profile.weather} onChange={event => update({ weather: event.target.value as ControlProfile["weather"] })}>{WEATHER_MODES.map(mode => <option key={mode} value={mode}>{WEATHER_SETTINGS[mode].label}</option>)}</select></label>
            <label>Viento<select value={profile.windMode} onChange={event => update({ windMode: event.target.value as ControlProfile["windMode"] })}><option value="off">Sin viento</option><option value="windy">Ventoso</option><option value="gale">Muy ventoso</option></select></label>
            <label>Niebla <output>{Math.round(profile.fog * 100)}%</output><input aria-label="Niebla" type="range" min="0" max="1" step="0.05" value={profile.fog} onChange={event => update({ fog: +event.target.value })} /></label>
         </div>
         <div className="scenario-tools-group"><h4><Clock3 size={16} />Hora del día</h4>
            <label>Transición de hora <output>{profile.hourTransitionSeconds.toFixed(1)} s</output><input aria-label="Transición de hora" type="range" min="0" max="10" step="0.1" value={profile.hourTransitionSeconds} onChange={event => update({ hourTransitionSeconds: +event.target.value })} /></label>
            <label className="scenario-tools-check"><input type="checkbox" checked={profile.celestialBodies} onChange={event => update({ celestialBodies: event.target.checked })} />Mostrar sol y luna</label>
            <label>Opacidad de los astros <output>{profile.celestialOpacity.toFixed(2)}</output><input aria-label="Opacidad de los astros" type="range" min="0" max="1" step="0.05" value={profile.celestialOpacity} disabled={!profile.celestialBodies} onChange={event => update({ celestialOpacity: +event.target.value })} /></label>
            <label>Hora simulada <output>{time}</output><input aria-label="Hora simulada" type="range" min="0" max="23.75" step="0.25" value={profile.hour} onChange={event => update({ hour: +event.target.value })} /></label>
         </div>
         <div className="scenario-tools-group"><h4><ScanEye size={16} />Cámaras infrarrojas</h4>
            <label>Visión infrarroja<select value={profile.infrared} onChange={event => update({ infrared: event.target.value as ControlProfile["infrared"] })}><option value="off">Desactivada</option><option value="scanning">Escaneando</option><option value="result">Resultado térmico</option></select></label>
            <label>Duración de escaneo <output>{profile.scanDuration.toFixed(1)} s</output><input aria-label="Duración de escaneo" type="range" min="0.5" max="20" step="0.5" value={profile.scanDuration} onChange={event => update({ scanDuration: +event.target.value })} /></label>
            <label>Velocidad de escaneo <output>{profile.scanSpeed.toFixed(2)}×</output><input aria-label="Velocidad de escaneo" type="range" min="0.25" max="4" step="0.25" value={profile.scanSpeed} onChange={event => update({ scanSpeed: +event.target.value })} /></label>
            <label className="scenario-tools-check"><input type="checkbox" checked={profile.cameraMotion} onChange={event => update({ cameraMotion: event.target.checked })} />Movimiento de cámaras</label>
         </div>
         </> : <StageEditor />}
      </fieldset>
      <div className="scenario-tools-status" role="status">{status === "loading" ? "Cargando ajustes…" : status === "saving" ? "Guardando…" : status === "saved" ? "Configuración guardada en JSON" : status === "readonly" ? "Configuración del proyecto" : "No se pudo cargar o guardar la configuración."}</div>
      {status === "error" && <button className="scenario-tools-retry" onClick={() => void (loaded ? save() : load())}>{loaded ? "Reintentar guardado" : "Reintentar carga"}</button>}
   </section>;
}
