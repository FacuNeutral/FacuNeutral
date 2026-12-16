import { useId } from "react";
import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import { WEATHER_SETTINGS, type WeatherMode } from "../environment/weather/weatherMode";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { useStageRuntime } from "../state/useStageRuntime";
import { useStages } from "../state/stagesStore";
import { elapsedStoryMinutes, stageClockMinute, stageStartMinutes } from "../data/stageSchema";
import type { ControlId } from "../data/scenarioControls";
import "./environment-weather-card.css";

/** The HUD reads the same saved scenario as the farm, without inventing sensor readings. */
export default function EnvironmentWeatherCard({ loading, controlProfile = "general" }: { loading: boolean; controlProfile?: ControlId }) {
   const scene = useEditorStore(state => state.db.scenarios.find(entry => entry.id === "main-3"));
   const base = useScenarioControls(state => state.database.profiles[controlProfile]);
   const { profile, stage } = useStageRuntime(base, controlProfile);
   const stages = useStages(state => state.database.scenarios[controlProfile]);
   const elapsed = useStages(state => state.active.scenario === controlProfile ? elapsedStoryMinutes(state.elapsed) : 0);
   const fallbackHour = scene?.hour ?? 12;
   const minute = stageClockMinute(stageStartMinutes(base, stages, fallbackHour), stage ? stages.indexOf(stage) : -1, elapsed, profile.hour ?? fallbackHour);
   const hour = (minute % 1440) / 60;
   return <WeatherCardVisual hour={hour} weather={profile.weather} loading={loading} />;
}

function weatherPhase(hour: number) {
   return hour < 5 || hour >= 20 ? "night" : hour < 9 ? "dawn" : hour >= 16.5 ? "sunset" : "day";
}

export function WeatherCardVisual({ hour, weather, loading = false, variant = "hud", temperature, humidity, wind }: {
   hour: number;
   weather: WeatherMode;
   loading?: boolean;
   variant?: "hud" | "app" | "header";
   temperature?: number;
   humidity?: number;
   wind?: number;
}) {
   const minutes = Math.round(hour * 60) % 1440;
   const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
   const cloudy = weather !== "clear";
   const phase = weatherPhase(hour);
   const tone = cloudy ? "rain" : phase;
   const phaseLabel = { night: "Noche", dawn: "Amanecer", sunset: "Atardecer", day: "Día" }[phase];
   const label = weather === "clear" ? phase === "day" ? "Soleado" : phase === "night" ? "Despejado" : phaseLabel : WEATHER_SETTINGS[weather].label;

   return <section className={variant === "hud" ? "story-weather" : variant === "header" ? "farm-weather-card farm-header-weather" : "farm-weather-card"} data-tone={tone} data-phase={phase} aria-label={`${variant === "header" ? "Clima del entorno" : `Hora y clima del entorno: ${time}`}: ${label}${wind === undefined ? "" : `, viento ${wind} kilómetros por hora`}${humidity === undefined ? "" : `, humedad ${humidity} por ciento`}${temperature === undefined ? "" : `, ${temperature} grados`}`} aria-hidden={loading}>
      <div className="story-weather-copy">
         {variant !== "header" && <time dateTime={time}>{time}</time>}
         {variant === "header" ? <span className="farm-header-weather-cycle" aria-hidden="true">
            <span className="farm-header-weather-readings">
               {temperature !== undefined && <span className="farm-header-temperature">{temperature} °C</span>}
               {humidity !== undefined && <span className="farm-header-weather-secondary">H {humidity}%</span>}
               {wind !== undefined && <span className="farm-header-weather-secondary">V {wind} km/h</span>}
            </span>
            <span className="farm-header-weather-condition">{label}</span>
         </span> : <span className="story-weather-label">{label}</span>}
         {variant === "app" && <span className="farm-weather-phase">{phaseLabel} · Hora del entorno</span>}
      </div>
      <WeatherIllustration hour={hour} weather={weather} animated />
   </section>;
}

export function WeatherIllustration({ hour, weather, animated = false }: { hour: number; weather: WeatherMode; animated?: boolean }) {
   const id = useId().replace(/:/g, "");
   const phase = weatherPhase(hour);
   const cloudy = weather !== "clear";
   const { rain, hail } = WEATHER_SETTINGS[weather];

   return <svg key={`${phase}-${weather}`} className={animated ? "story-weather-art" : "weather-art-static"}
      data-tone={cloudy ? "rain" : phase} viewBox="0 0 150 130" fill="none" aria-hidden="true">
         <defs>
            <radialGradient id={`${id}-orb`} cx=".35" cy=".25" r=".8"><stop stopColor="var(--weather-light)" /><stop offset=".6" stopColor="var(--weather-accent)" /><stop offset="1" stopColor="var(--weather-deep)" /></radialGradient>
            <linearGradient id={`${id}-cloud`} x2="0" y2="1"><stop stopColor="var(--weather-cloud-light)" /><stop offset="1" stopColor="var(--weather-cloud-dark)" /></linearGradient>
         </defs>
         <ellipse cx="80" cy="70" rx="58" ry="48" fill="var(--weather-accent)" opacity=".06" />
         {!cloudy && phase !== "night" && <g className="weather-sun">
            <g className="weather-rays" stroke="var(--weather-accent)" strokeWidth="7" strokeLinecap="round">{Array.from({ length: 8 }, (_, index) => <path key={index} d="M80 16v8" transform={`rotate(${index * 45} 80 62)`} />)}</g>
            <circle cx="80" cy="62" r="30" fill={`url(#${id}-orb)`} stroke="var(--weather-light)" strokeWidth="1.5" />
            <path d="M61 59a21 21 0 0 1 19-18" stroke="white" strokeOpacity=".35" strokeWidth="3" strokeLinecap="round" />
         </g>}
         {!cloudy && phase === "night" && <g className="weather-moon"><path d="M100 24a37 37 0 1 0 20 58A34 34 0 0 1 100 24Z" fill={`url(#${id}-orb)`} stroke="var(--weather-light)" strokeWidth="1.3" /></g>}
         {!cloudy && <g className="weather-stars" fill="var(--weather-light)"><path d="m29 35 2 6 5 2-5 2-2 6-2-6-5-2 5-2ZM126 28l2 6 5 2-5 2-2 6-2-6-5-2 5-2Z" /><circle cx="113" cy="105" r="2" /></g>}
         <g className="weather-cloud weather-cloud-back" fill={`url(#${id}-cloud)`}><path d="M91 91c-14 0-15-18-3-21 0-16 24-20 29-5 15-4 25 10 18 20-3 5-9 6-15 6Z" /></g>
         <g className="weather-cloud weather-cloud-front" fill={`url(#${id}-cloud)`}><path d={cloudy ? "M36 81C12 81 12 54 32 51c-1-19 25-29 38-14 17-23 49-8 45 14 23-1 30 30 5 32Z" : "M28 105c-16 0-18-18-4-21 1-14 22-19 29-5 17-4 24 13 13 22-4 4-10 4-15 4Z"} /></g>
         {rain && <g>
            <g className="weather-rain" stroke="var(--weather-accent)" strokeWidth={animated ? 3 : 5} strokeLinecap="round">{[32, 48, 65, 83, 101, 119].map((x, index) => <path key={x} d={`M${x} ${animated ? 89 : 89 + (index % 2) * 8}l-4 10`} style={animated ? { animationDelay: `${index * -.23}s` } : undefined} />)}</g>
            {animated && <path className="weather-bolt" d="m78 68-17 27h15l-5 22 26-33H82l9-16Z" fill="#ffe7a0" stroke="#fff2be" strokeLinejoin="round" />}
         </g>}
         {hail && <g fill="var(--weather-light)"><circle cx="40" cy="108" r="3" /><circle cx="105" cy="110" r="3" /><circle cx="57" cy="119" r="2" /></g>}
   </svg>;
}
