import { useEffect, useState } from "react";
import { PORTRAIT_WEATHER } from "@/iagro/use-cases/components/portraitWeatherEvents";
import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import { useStages } from "../state/stagesStore";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { type ControlProfile } from "../data/scenarioControls";
import { controlOverridesSchema, type Stage, type EntityProfile } from "../data/stageSchema";

const labels: Record<string, string> = { hour: "Hora", hourTransitionSeconds: "Transición de hora (s)", celestialBodies: "Sol y luna", celestialOpacity: "Opacidad de los astros", weather: "Clima", windMode: "Viento", fog: "Niebla", infrared: "Infrarrojo", scanSpeed: "Velocidad de escaneo", scanDuration: "Duración de escaneo (s)", cameraMotion: "Movimiento de cámaras", portraitCharacter: "Personaje", portraitAnimation: "Animación del personaje", portraitEvent: "Evento del personaje", portraitTint: "Filtro del personaje", portraitTintIntensity: "Intensidad del filtro", portraitTintColors: "Colores del filtro" };
const options: Record<string, string[]> = { weather: ["clear", "overcast", "drizzle", "rainy", "hail", "hailstorm"], windMode: ["off", "windy", "gale"], infrared: ["off", "scanning", "result"], portraitTint: ["auto", "day", "morning", "evening", "night", "cloudy"] };
const values: Record<string, string> = { clear: "Despejado", overcast: "Nublado", drizzle: "Llovizna", rainy: "Lluvia", hail: "Granizo", hailstorm: "Tormenta con granizo", off: "Desactivado", windy: "Ventoso", gale: "Muy ventoso", scanning: "Escaneando", result: "Resultado", none: "Ninguno", rain: "Lluvia", auto: "Automático", day: "Día", morning: "Mañana", evening: "Tarde", night: "Noche", cloudy: "Nublado" };

function PropertyInput({ name, value, onChange }: { name: string; value: unknown; onChange: (value: unknown) => void }) {
   if (typeof value === "boolean") return <select aria-label={labels[name]} value={String(value)} onChange={e => onChange(e.target.value === "true")}><option value="true">Activado</option><option value="false">Desactivado</option></select>;
   if (name === "portraitEvent") return <select aria-label={labels[name]} value={String(value)} onChange={e => onChange(e.target.value)}>{Object.entries(PORTRAIT_WEATHER).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>;
   if (options[name]) return <select aria-label={labels[name]} value={String(value)} onChange={e => onChange(e.target.value)}>{options[name].map(option => <option key={option} value={option}>{values[option]}</option>)}</select>;
   if (typeof value === "object" && value) return <div>{Object.entries(value).map(([phase, color]) => <label key={phase}>{values[phase] ?? phase}<input type="color" value={String(color)} onChange={e => onChange({ ...value, [phase]: e.target.value })} /></label>)}</div>;
   return <input aria-label={labels[name]} type={typeof value === "number" ? "number" : "text"} step="0.05" value={String(value)} onChange={e => onChange(typeof value === "number" ? e.target.valueAsNumber : e.target.value)} />;
}

export default function StageEditor() {
   const selected = useScenarioControls(s => s.database.selected);
   const base = useScenarioControls(s => s.database.profiles[selected]);
   const database = useStages(s => s.database), active = useStages(s => s.active);
   const loaded = useStages(s => s.loaded), status = useStages(s => s.status), profilesDb = useStages(s => s.profiles);
   const playing = useStages(s => s.playing), showColliders = useStages(s => s.showColliders);
   const elapsed = useStages(s => Math.floor(s.elapsed));
   const source = useEditorStore(s => s.db.scenarios.find(s => s.id === "main-3"));
   const [tab, setTab] = useState("properties"), [error, setError] = useState("");
   const [profileId, setProfileId] = useState("bird");
   const stages = database.scenarios[selected];
   const stage = stages.find(stage => active.scenario === selected && stage.id === active.stage) ?? stages.find(s => s.scene) ?? stages[0];
   useEffect(() => { void useStages.getState().load(); }, []);
   useEffect(() => { if (useStages.getState().active.scenario !== selected) useStages.getState().activate(selected); }, [selected]);
   const patch = (patch: Partial<Stage>) => {
      try { useStages.getState().patch(selected, stage.id, patch); setError(""); }
      catch { setError("Revisa los valores: los sucesos deben quedar dentro de la duración y los ajustes dentro de su rango."); }
   };
   const property = (key: string, value: unknown) => {
      const result = controlOverridesSchema.safeParse({ ...stage.overrides, [key]: value });
      if (result.success) patch({ overrides: result.data }); else setError("Ese valor está fuera del rango permitido.");
   };
   const profile = profilesDb.profiles[profileId];
   const updateProfile = (patch: Partial<EntityProfile>) => {
      try { useStages.getState().setProfiles({ ...profilesDb, profiles: { ...profilesDb.profiles, [profileId]: { ...profile, ...patch } } }); setError(""); }
      catch { setError("Perfil inválido. Revisa los rangos; los sucesos raros deben estar separados al menos 20 segundos."); }
   };
   return <div className="stage-editor">
      <h4>Edición de etapa</h4>
      <label>Etapa<select aria-label="Etapa" value={stage.id} onChange={e => useStages.getState().activate(selected, e.target.value)}>{stages.map(s => <option key={s.id} value={s.id}>{s.name}{!s.scene ? " · sin escenario" : ""}</option>)}</select></label>
      <div className="stage-playback"><button onClick={() => useStages.setState({ playing: !playing })}>{playing ? "Pausar" : "Reanudar"}</button><button onClick={() => useStages.setState(s => ({ elapsed: 0, cycle: s.cycle + 1 }))}>Reiniciar</button><output>{elapsed} s{stage.duration > 0 ? ` / ${stage.duration} s` : " · sin límite"}</output></div>
      <div className="stage-tabs" role="tablist" aria-label="Secciones de etapa">{[["properties", "Ajustes"], ["events", "Sucesos"], ["profiles", "Perfiles"], ["collisions", "Colisiones"]].map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
      <fieldset disabled={!loaded || status === "readonly"}>
         {tab === "properties" && <div role="tabpanel">
            {!stage.scene && <p className="scenario-tools-hint">Introducción sin simulación. La siguiente etapa inicia el funcionamiento del entorno.</p>}
            {Object.entries(base).map(([key, value]) => <div key={key} className="stage-property"><label>{labels[key] ?? key}<select aria-label={`Origen: ${labels[key] ?? key}`} value={key in stage.overrides ? "custom" : "inherit"} onChange={e => {
               if (e.target.value === "inherit") { const overrides = { ...stage.overrides }; delete overrides[key]; patch({ overrides }); }
               else property(key, value);
            }}><option value="inherit">Igual al escenario</option><option value="custom">Personalizado</option></select></label>
               {key in stage.overrides ? <PropertyInput name={key} value={stage.overrides[key]} onChange={v => property(key, v)} /> : <p className="scenario-tools-hint">{typeof value === "object" ? "Colores del escenario" : values[String(value)] ?? (typeof value === "boolean" ? value ? "Activado" : "Desactivado" : String(value))}</p>}
            </div>)}
         </div>}
         {tab === "events" && <div role="tabpanel">
            {stage.birdRoutine && <div className="scenario-tools-group"><h4>Despertar y salida programada</h4>
               <label>Sueño inicial (s)<input type="number" min="0" max="60" step=".5" value={stage.birdRoutine.sleepSeconds} onChange={e => patch({ birdRoutine: { ...stage.birdRoutine, sleepSeconds: e.target.valueAsNumber } })} /></label>
               <label>Margen entre salidas (s)<input type="number" min=".5" max="10" step=".1" value={stage.birdRoutine.departureSpacing} onChange={e => patch({ birdRoutine: { ...stage.birdRoutine, departureSpacing: e.target.valueAsNumber } })} /></label>
               <p className="scenario-tools-hint">Cada ave llega a su punto inicial del jardín antes de comenzar su comportamiento natural. {stage.farmerRoutine ? "La farmer abre el portón y arrea durante dos segundos antes de la salida." : "El portón se abre al aproximarse la primera ave."}</p>
               {Object.entries(stage.birdRoutine.gardenPoints).map(([id, point], index) => <div key={id}><label>Destino inicial · ave {index + 1}</label><div className="stage-coordinates">{["X", "Z"].map((axis, i) => <label key={axis}>{axis}<input type="number" step=".1" value={Number(point[i])} onChange={e => { const next = [...point] as [number, number]; next[i] = e.target.valueAsNumber; patch({ birdRoutine: { ...stage.birdRoutine, gardenPoints: { ...stage.birdRoutine.gardenPoints, [id]: next } } }); }} /></label>)}</div></div>)}
            </div>}
            {stage.ventilation && <div className="stage-event">
               <h4>Ventilación por amoníaco · simulación</h4>
               <p className="scenario-tools-hint">Encendido manual al entrar. Después se activa la regla automática. Valores ilustrativos, sin conexión a equipos reales.</p>
               {([["ammoniaPpm", "Amoníaco simulado (ppm)"], ["activationPpm", "Umbral de activación simulado (ppm)"], ["automaticAfterSeconds", "Activar programación después de (s)"]] as const).map(([key, label]) => <label key={key}>{label}<input type="number" min={key === "activationPpm" ? 1 : 0} max={key === "automaticAfterSeconds" ? 3600 : 1000} value={stage.ventilation![key]} onChange={e => { if (Number.isFinite(e.target.valueAsNumber)) patch({ ventilation: { ...stage.ventilation!, [key]: e.target.valueAsNumber } }); }} /></label>)}
            </div>}
            <label>Duración (s)<input type="number" min="0" max="3600" value={stage.duration} onChange={e => patch({ duration: e.target.valueAsNumber, ...(e.target.valueAsNumber === 0 ? { loop: false } : {}) })} /></label>
            <label className="scenario-tools-check"><input type="checkbox" disabled={stage.duration === 0} checked={stage.duration > 0 && stage.loop} onChange={e => patch({ loop: e.target.checked })} />Repetir etapa</label>
            <p className="scenario-tools-hint">Duración 0: sin límite y sin repetir sucesos. Para repetir, indica una duración y activa Repetir etapa. Reiniciar vuelve a ejecutar la secuencia.</p>
            {stage.events.map((event, index) => {
               const change = (value: typeof event) => patch({ events: stage.events.map((e, i) => i === index ? value : e) });
               return <div className="stage-event" key={index}>
                  <label>Segundo<input type="number" min="0" max={stage.duration > 0 ? stage.duration - .1 : 3600} step=".1" value={event.at} onChange={e => change({ ...event, at: e.target.valueAsNumber })} /></label>
                  {event.kind === "environment" ? <><label>Propiedad<select value={Object.keys(event.values)[0] ?? "weather"} onChange={e => change({ ...event, values: { [e.target.value]: base[e.target.value] } })}>{Object.keys(base).map(key => <option key={key} value={key}>{labels[key] ?? key}</option>)}</select></label>{Object.entries(event.values).map(([name, value]) => <PropertyInput key={name} name={name} value={value} onChange={v => change({ ...event, values: { ...event.values, [name]: v } as Partial<ControlProfile> })} />)}</>
                     : <><label>Entidad o equipo<select value={event.target} onChange={e => change({ ...event, target: e.target.value })}><option value="chicken">Todas las gallinas</option><option value="duck">Todos los patos</option><option value="fan">Ventiladores</option>{source?.objects.map(o => <option key={o.id} value={o.id}>{o.object} · {o.id}</option>)}</select></label>
                        <label>Perfil<select value={event.profile ?? ""} onChange={e => change({ ...event, profile: e.target.value || undefined })}><option value="">Conservar perfil</option>{Object.entries(profilesDb.profiles).map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}</select></label>
                        <label>Acción<select value={event.animation ?? ""} onChange={e => change({ ...event, animation: e.target.value as typeof event.animation || undefined })}>{[["", "Según perfil"], ["idle", "Reposo"], ["walk", "Caminar"], ["peck", "Picotear"], ["flap", "Saltar y aletear"], ["off", "Apagado"], ["low", "Bajo"], ["high", "Alto"], ["rolled", "Enrollado"], ["covered", "Cubierto"]].map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
                        <label className="scenario-tools-check"><input type="checkbox" checked={!!event.position} onChange={e => change({ ...event, position: e.target.checked ? [0, 0, 0] : undefined })} />Cambiar posición</label>
                        {event.position && <div className="stage-coordinates">{["X", "Y", "Z"].map((axis, i) => <label key={axis}>{axis}<input type="number" step=".1" value={Number(event.position![i])} onChange={e => { const position = [...event.position] as [number, number, number]; position[i] = e.target.valueAsNumber; change({ ...event, position }); }} /></label>)}</div>}
                     </>}
                  <button onClick={() => patch({ events: stage.events.filter((_, i) => i !== index) })}>Eliminar suceso</button>
               </div>;
            })}
            <div className="stage-playback"><button onClick={() => patch({ events: [...stage.events, { kind: "environment", at: 0, values: { weather: base.weather } }] })}>Añadir cambio de ambiente</button><button onClick={() => patch({ events: [...stage.events, { kind: "entity", at: 0, target: "chicken", profile: "bird" }] })}>Añadir acción de entidad</button></div>
         </div>}
         {tab === "profiles" && <div role="tabpanel">
            <p className="scenario-tools-hint">Los perfiles se comparten entre etapas. Cada entidad puede heredar el perfil de su tipo o tener uno propio.</p>
            <label>Perfil de funcionamiento<select value={profileId} onChange={e => setProfileId(e.target.value)}>{Object.entries(profilesDb.profiles).map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}</select></label>
            <button onClick={() => { const id = `profile-${Date.now()}`; useStages.getState().setProfiles({ ...profilesDb, profiles: { ...profilesDb.profiles, [id]: { ...profile, name: "Perfil personalizado" } } }); setProfileId(id); }}>Duplicar perfil</button>
            <label>Nombre del perfil<input value={profile.name} onChange={e => updateProfile({ name: e.target.value })} /></label>
            <label>Funcionamiento<select value={profile.mode} onChange={e => updateProfile({ mode: e.target.value as EntityProfile["mode"] })}><option value="bird">Ave natural</option><option value="sleep">Dormir en cama libre</option><option value="stationary">En reposo</option><option value="equipment">Equipo animado</option></select></label>
            {([["speed", "Velocidad (m/s)"], ["radius", "Radio de colisión"], ["separation", "Separación habitual"], ["rareInterval", "Intervalo de salto raro (s)"], ["rareChance", "Probabilidad de salto (0–1)"], ["socialInterval", "Intervalo social (s)"]] as const).map(([key, label]) => <label key={key}>{label}<input type="number" step=".05" value={profile[key]} onChange={e => updateProfile({ [key]: e.target.valueAsNumber })} /></label>)}
            {([["idleSeconds", "Pausas (s)"], ["walkSeconds", "Caminatas (s)"], ["peckCount", "Picoteos consecutivos (1–3)"]] as const).map(([key, label]) => <div key={key}><label>{label}</label><div className="stage-coordinates">{[0, 1].map(i => <label key={i}>{i ? "Máximo" : "Mínimo"}<input type="number" step={key === "peckCount" ? 1 : .5} value={Number(profile[key][i])} onChange={e => { const range = [...profile[key]] as [number, number]; range[i] = e.target.valueAsNumber; updateProfile({ [key]: range }); }} /></label>)}</div></div>)}
            <label>Animación de equipo<select value={profile.animation} onChange={e => updateProfile({ animation: e.target.value as EntityProfile["animation"] })}>{["idle", "sleep", "walk", "peck", "flap", "off", "low", "high", "rolled", "covered"].map(value => <option key={value}>{value}</option>)}</select></label>
            <h4>Asignaciones de entidades</h4>{source?.objects.filter(o => ["chicken", "duck", "farmer", "fan", "supply-system", "crop-cover"].includes(o.object)).map(o => <label key={o.id}>{o.object} · {o.id}<select value={profilesDb.assignments[o.id] ?? ""} onChange={e => { const assignments = { ...profilesDb.assignments }; if (e.target.value) assignments[o.id] = e.target.value; else delete assignments[o.id]; useStages.getState().setProfiles({ ...profilesDb, assignments }); }}><option value="">Según tipo de entidad</option>{Object.entries(profilesDb.profiles).map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}</select></label>)}
         </div>}
         {tab === "collisions" && <div role="tabpanel"><label className="scenario-tools-check"><input type="checkbox" checked={showColliders} onChange={e => useStages.setState({ showColliders: e.target.checked })} />Ver mallas rojas de colisión</label><p className="scenario-tools-hint">Cajas simples para paredes, cercas, rocas y equipos dentro del corral y jardín. Las puertas abiertas dejan paso. Las aves giran al encontrar un obstáculo.</p></div>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <p className="scenario-tools-status" role="status">{status === "saved" ? "Etapas y perfiles guardados" : status === "saving" ? "Guardando…" : status === "loading" ? "Cargando etapas…" : status === "readonly" ? "Configuración del proyecto" : "No se pudieron cargar o guardar las etapas."}</p>
      {status === "error" && <button onClick={() => void (loaded ? useStages.getState().save() : useStages.getState().load())}>Reintentar</button>}
   </div>;
}
