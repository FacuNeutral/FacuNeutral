import { useEffect, useMemo, useState } from "react";
import { createPortraitTimeline } from "@/iagro/use-cases/components/portraitTimeline";
import AnimatedPortrait from "@/iagro/use-cases/components/AnimatedPortrait";
import PortraitImage from "@/iagro/use-cases/components/PortraitImage";
import { decodePortrait, resolvePortraitAsset } from "@/iagro/use-cases/components/portraitSheet";
import { PORTRAIT_WEATHER, type PortraitWeatherEvent } from "@/iagro/use-cases/components/portraitWeatherEvents";
import { portraitDatabaseSchema, portraitResource, type PortraitCharacter } from "../data/portraitAnimations";
import { usePortraitDatabase } from "../state/portraitAnimations";
import { checkPortraitOriginals, type PortraitReport } from "./portraitChecks";
import "./portrait-animation-lab.css";

const assets = import.meta.glob("/app/iagro/use-cases/assets/images/chat/**/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const prefix = "/app/iagro/use-cases/assets/images/chat/";
const resolve = (file: string) => resolvePortraitAsset(file, path => assets[prefix + path] ?? "");
const availableOriginals = Object.keys(assets).filter(f => f.includes("/originals/")).map(f => f.slice(prefix.length));

declare global {
  interface Window { __portraitLab?: { run: (candidate?: string) => Promise<PortraitReport>; showFrame: (id: string) => void; characterId: string; durationMs: number }; }
}

export default function PortraitAnimationLab() {
  const { database, setDatabase, ready, error } = usePortraitDatabase();
  const [characterId, setCharacterId] = useState(database.characters[0].id);
  const [clipId, setClipId] = useState(database.characters[0].clips[0].id);
  const [original, setOriginal] = useState(true);
  const [nativeSize, setNativeSize] = useState(false);
  const [fullCycle, setFullCycle] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [compare, setCompare] = useState(true);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [report, setReport] = useState<PortraitReport>();
  const [candidate, setCandidate] = useState("");
  const [selectedFrame, setSelectedFrame] = useState("");
  const [decoded, setDecoded] = useState(false);
  const character = database.characters.find(c => c.id === characterId) ?? database.characters[0];
  const clip = character.clips.find(c => c.id === clipId) ?? character.clips[0];
  const timeline = useMemo(() => createPortraitTimeline(portraitResource(fullCycle ? character : { ...character, sequence: [clip.id], clips: character.clips.map(c => c.id === clip.id ? { ...c, pauseMs: 0, repeat: 1 } : c) }, resolve, original)), [character, clip.id, fullCycle, original]);
  const duration = timeline.reduce((sum, f) => sum + f.durationMs, 0);
  let elapsed = 0;
  const segments = timeline.map(frame => { const start = elapsed; elapsed += frame.durationMs; return { ...frame, start }; });
  const current = [...segments].reverse().find(f => f.start <= time % duration) ?? segments[0];
  const frame = character.frames.find(f => f.id === selectedFrame) ?? character.frames.find(f => resolve(original ? f.original : f.reduced) === current.src) ?? character.frames[0];
  const shown = selectedFrame ? resolve(original ? frame.original : frame.reduced) : current.src;
  const baseFrame = character.frames.find(f => f.id === character.base)!;
  const base = resolve(original ? baseFrame.original : baseFrame.reduced);
  const simulatorResource = useMemo(() => portraitResource(character, resolve, original), [character, original]);
  const [weatherPlaying, setWeatherPlaying] = useState(true);
  const evidence = report?.characterId === character.id ? report.frames.find(f => f.frameId === frame.id) : undefined;
  const reviewCurrent = evidence && frame.review.sha256 === evidence.sha256;

  function edit(change: (draft: PortraitCharacter) => void) {
    const next = structuredClone(database);
    change(next.characters.find(c => c.id === character.id)!);
    setDatabase(next); setDirty(true); setPlaying(false); setTime(0);
  }
  useEffect(() => {
    let active = true;
    setDecoded(false);
    Promise.all(character.frames.map(f => {
      const src = resolve(original ? f.original : f.reduced);
      if (!src) return Promise.reject(new Error("Falta una imagen en la resolución seleccionada."));
      return decodePortrait(src);
    })).then(() => { if (active) setDecoded(true); }).catch(e => { if (active) setStatus(e.message); });
    return () => { active = false; };
  }, [character.frames, original]);
  useEffect(() => {
    if (!playing || !decoded) return;
    let handle = 0, previous = performance.now();
    const tick = (now: number) => { const delta = now - previous; previous = now; if (!document.hidden) setTime(t => (t + delta * speed) % duration); handle = requestAnimationFrame(tick); };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [playing, decoded, speed, duration]);

  async function run(candidateFile?: string) {
    setBusy(true); setPlaying(false); setStatus("Analizando originales a resolución nativa…");
    try {
      const result = await checkPortraitOriginals(character, file => resolve(file) || prefix + file, candidateFile);
      setReport(result);
      const response = await fetch("/api/portrait-animations/report", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(result) });
      if (!response.ok) throw new Error("No se pudo guardar el informe.");
      setStatus(result.technicalPass ? "Comprobaciones técnicas completadas. Revisa visualmente la naturalidad." : "Hay errores técnicos: revisa el informe.");
      return result;
    } catch (e) { setStatus(String(e instanceof Error ? e.message : e)); throw e; }
    finally { setBusy(false); }
  }
  useEffect(() => {
    window.__portraitLab = { run, showFrame: id => { setOriginal(true); setNativeSize(true); setPlaying(false); setSelectedFrame(id); }, characterId: character.id, durationMs: duration };
    return () => { delete window.__portraitLab; };
  });

  async function save() {
    setBusy(true);
    try {
      const validated = portraitDatabaseSchema.parse(database);
      const response = await fetch("/api/portrait-animations", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(validated) });
      if (!response.ok) throw new Error((await response.json()).error ?? "No se pudo guardar.");
      setDirty(false); setStatus("JSON guardado. Los ajustes se aplican al volver al chat.");
    } catch (e) { setStatus(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }
  function stepFrame(direction: number) {
    const index = Math.max(0, segments.findIndex(f => f === current));
    setSelectedFrame(""); setPlaying(false);
    setTime(segments[(index + direction + segments.length) % segments.length].start);
  }
  const changeClip = (key: "pauseMs" | "repeat" | "durationMs", value: number) => edit(c => { c.clips.find(x => x.id === clip.id)![key] = value; });

  return <section className="portrait-lab" data-ready={ready} aria-label="Editor de animaciones">
    <header><div><small>CANVAS · RETRATOS</small><h1>Editor de animaciones</h1><p>Ajusta el ritmo. Revisa cada cuadro con sus originales.</p></div><button disabled={!ready || busy || !dirty} onClick={save}>{busy ? "Procesando…" : dirty ? "Guardar JSON · cambios pendientes" : "JSON guardado"}</button></header>
    {(error || status) && <p role="status" className="portrait-lab-status">{error || status}</p>}
    <fieldset disabled={!ready || busy} className="portrait-lab-layout">
      <aside>
        <label>Personaje<select aria-label="Personaje" value={character.id} onChange={e => { setCharacterId(e.target.value); setSelectedFrame(""); setTime(0); setReport(undefined); }}>{database.characters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Animación<select aria-label="Animación" value={clip.id} onChange={e => { setClipId(e.target.value); setFullCycle(false); setTime(0); setSelectedFrame(""); }}>{character.clips.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Nombre<input value={clip.name} onChange={e => edit(c => { c.clips.find(x => x.id === clip.id)!.name = e.target.value; })} /></label>
        <div className="portrait-lab-pair"><label>Pausa base (ms)<input type="number" min="0" max="60000" value={clip.pauseMs} onChange={e => changeClip("pauseMs", Number(e.target.value))} /></label><label>Repeticiones<input type="number" min="1" max="10" value={clip.repeat} onChange={e => changeClip("repeat", Number(e.target.value))} /></label></div>
        <p className="portrait-lab-hint">Pausa 0: movimiento continuo. La pausa se muestra antes de cada repetición.</p>
        <label>Duración general (ms)<input aria-label="Duración general" type="number" min="16" max="10000" value={clip.durationMs} onChange={e => changeClip("durationMs", Number(e.target.value))} /></label>
        <p className="portrait-lab-hint">Se aplica a todos los cuadros sin duración individual.</p>
        <button onClick={() => edit(c => { c.clips.find(x => x.id === clip.id)!.frames.forEach(f => { delete f.durationMs; }); })}>Usar duración general en todos</button>
        <h2>Simulador climático</h2>
        <label>Evento climático<select aria-label="Evento climático" value={character.previewWeather} onChange={e => edit(c => { c.previewWeather = e.target.value as PortraitWeatherEvent; })}>{Object.entries(PORTRAIT_WEATHER).map(([id, label]) => <option value={id} key={id}>{label}</option>)}</select></label>
        <p className="portrait-lab-hint">Prueba por personaje. Cada escenario podrá indicar su evento actual de forma independiente.</p>
        <button aria-pressed={weatherPlaying} onClick={() => setWeatherPlaying(value => !value)}>{weatherPlaying ? "Pausar simulador" : "Reanudar simulador"}</button>
        <h2>Orden del ciclo</h2>
        {character.sequence.map((id, index) => <div className="portrait-lab-sequence" key={index}><select aria-label={`Animación del ciclo ${index + 1}`} value={id} onChange={e => edit(c => { c.sequence[index] = e.target.value; })}>{character.clips.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select><button aria-label={`Subir animación ${index + 1}`} disabled={index === 0} onClick={() => edit(c => { [c.sequence[index - 1], c.sequence[index]] = [c.sequence[index], c.sequence[index - 1]]; })}>↑</button><button aria-label={`Quitar animación ${index + 1}`} disabled={character.sequence.length === 1} onClick={() => edit(c => { c.sequence.splice(index, 1); })}>×</button></div>)}
        <button onClick={() => edit(c => { c.sequence.push(clip.id); })}>+ Añadir al ciclo</button>
        <button onClick={() => edit(c => { const id = `clip-${Date.now()}`; c.clips.push({ id, durationMs: 65, name: "Nueva animación", pauseMs: 2500, repeat: 1, frames: [{ frameId: c.base }] }); setClipId(id); })}>+ Nueva animación</button>
        <h2>Incorporar un original</h2>
        <select aria-label="Nuevo original" value={candidate} onChange={e => setCandidate(e.target.value)}><option value="">Seleccionar imagen…</option>{availableOriginals.filter(file => !character.frames.some(f => f.original === file)).map(file => <option key={file}>{file}</option>)}</select>
        <button disabled={!candidate} onClick={() => edit(c => { const id = `frame-${Date.now()}`; c.frames.push({ id, original: candidate, reduced: candidate.replace("/originals/", "/"), review: { status: "pending", note: "", sha256: "" } }); c.clips.find(x => x.id === clip.id)!.frames.push({ frameId: id }); setOriginal(true); setCandidate(""); })}>+ Añadir cuadro</button>
      </aside>
      <div className="portrait-lab-main">
        <div className="portrait-lab-weather-demo">
          <div className="portrait-lab-avatar"><AnimatedPortrait resource={simulatorResource} alt={character.name} weather={character.previewWeather} paused={!weatherPlaying} /></div>
          <div><h2>Clima alrededor del retrato</h2><p>{PORTRAIT_WEATHER[character.previewWeather]} · capa superior en loop</p><small>El área incluye el pelo, las manos y el espacio exterior al círculo. La iluminación del retrato permanece constante.</small></div>
        </div>
        <div className="portrait-lab-toolbar"><label>Resolución<select aria-label="Resolución" value={original ? "original" : "reduced"} onChange={e => setOriginal(e.target.value === "original")}><option value="original">Original · fuente completa</option><option value="reduced">Reducida · 300 × 300</option></select></label><label><input type="checkbox" checked={nativeSize} onChange={e => setNativeSize(e.target.checked)} /> Tamaño nativo (1:1)</label><label><input type="checkbox" checked={compare} onChange={e => setCompare(e.target.checked)} /> Comparar con base</label></div>
        <div className={`portrait-lab-previews ${nativeSize ? "native" : ""}`}><figure><div className="portrait-lab-image-wrap">{shown ? <PortraitImage data-testid="portrait-preview" src={shown} alt="Vista previa del personaje" /> : <p>Versión reducida pendiente. Genera su compresión desde el original.</p>}</div><figcaption>{frame.id} · {original ? "Original" : "Reducida"}</figcaption></figure>{compare && <figure><div className="portrait-lab-image-wrap"><PortraitImage src={base} alt="Imagen base de referencia" /></div><figcaption>Base · misma resolución</figcaption></figure>}</div>
        <div className="portrait-lab-toolbar"><button aria-pressed={fullCycle} disabled={!decoded} onClick={() => { setFullCycle(true); setSelectedFrame(""); setTime(0); setPlaying(true); }}>Reproducir ciclo completo</button><button aria-pressed={!fullCycle} disabled={!decoded} onClick={() => { setFullCycle(false); setSelectedFrame(""); setTime(0); setPlaying(true); }}>Probar animación seleccionada</button></div><p>{fullCycle ? "Ciclo completo · incluye animaciones, pausas y repeticiones" : "Animación seleccionada · sin pausas"}</p><div className="portrait-lab-toolbar"><button onClick={() => stepFrame(-1)}>Cuadro anterior</button><button onClick={() => stepFrame(1)}>Cuadro siguiente</button><button disabled={!decoded} onClick={() => { setSelectedFrame(""); setPlaying(!playing); }}>{playing ? "Pausar" : "Reproducir"}</button><label><input type="checkbox" checked={fullCycle} onChange={e => { setFullCycle(e.target.checked); setTime(0); setSelectedFrame(""); }} /> Ciclo completo con pausas</label><label>Velocidad<select value={speed} onChange={e => setSpeed(Number(e.target.value))}>{[.25, .5, 1, 2].map(n => <option key={n} value={n}>{n}×</option>)}</select></label><output>{Math.round(time)} / {duration} ms</output></div>
        <input className="portrait-lab-scrubber" aria-label="Posición en la línea de tiempo" type="range" min="0" max={Math.max(0, duration - 1)} step="1" value={Math.min(time, duration - 1)} onChange={e => { setPlaying(false); setSelectedFrame(""); setTime(Number(e.target.value)); }} />
        <div className="portrait-lab-timeline" aria-label="Línea de tiempo">{segments.map((f, i) => <button key={i} style={{ width: f.durationMs * (fullCycle ? .15 : 1), flex: "none" }} title={`${f.start}–${f.start + f.durationMs} ms`} onClick={() => { setPlaying(false); setSelectedFrame(""); setTime(f.start); }}>{f.src === base ? "Base" : i + 1}<small>{f.durationMs} ms</small></button>)}</div>
        <h2>Cuadros de {clip.name}</h2>
        <div className="portrait-lab-frames">{clip.frames.map((f, index) => { const asset = character.frames.find(x => x.id === f.frameId)!; return <article key={index}><button className="portrait-lab-thumbnail" onClick={() => { setSelectedFrame(f.frameId); setPlaying(false); }}><PortraitImage src={resolve(original ? asset.original : asset.reduced)} alt={`Cuadro ${index + 1}`} /></button><select aria-label={`Imagen del cuadro ${index + 1}`} value={f.frameId} onChange={e => edit(c => { c.clips.find(x => x.id === clip.id)!.frames[index].frameId = e.target.value; })}>{character.frames.map(x => <option value={x.id} key={x.id}>{x.id}</option>)}</select><label><input aria-label={`Duración individual del cuadro ${index + 1}`} type="checkbox" checked={f.durationMs !== undefined} onChange={e => edit(c => { const target = c.clips.find(x => x.id === clip.id)!.frames[index]; if (e.target.checked) target.durationMs = clip.durationMs; else delete target.durationMs; })} /> Duración individual</label><label>Duración (ms)<input aria-label={`Duración del cuadro ${index + 1}`} type="number" min="16" max="10000" disabled={f.durationMs === undefined} value={f.durationMs ?? clip.durationMs} onChange={e => edit(c => { c.clips.find(x => x.id === clip.id)!.frames[index].durationMs = Number(e.target.value); })} /></label><div><button disabled={index === 0} aria-label={`Mover cuadro ${index + 1} antes`} onClick={() => edit(c => { const a = c.clips.find(x => x.id === clip.id)!.frames; [a[index - 1], a[index]] = [a[index], a[index - 1]]; })}>←</button><button aria-label={`Duplicar cuadro ${index + 1}`} onClick={() => edit(c => { c.clips.find(x => x.id === clip.id)!.frames.splice(index + 1, 0, { ...f }); })}>+</button><button disabled={clip.frames.length === 1} aria-label={`Quitar cuadro ${index + 1}`} onClick={() => edit(c => { c.clips.find(x => x.id === clip.id)!.frames.splice(index, 1); })}>×</button></div></article>; })}</div>
        <div className="portrait-lab-review"><h2>Prueba y revisión de originales</h2><p>Los análisis usan siempre los píxeles originales, incluso al previsualizar la versión reducida. Los indicadores no certifican naturalidad.</p><button onClick={() => { void run().catch(() => {}); }}>Analizar originales</button>{report && <><p>{report.sourceSize.join(" × ")} px · {report.frames.length} originales · {report.technicalPass ? "Sin errores técnicos" : "Errores técnicos"} · revisión visual pendiente</p><div className="portrait-lab-report">{report.frames.map(f => <button key={f.frameId} onClick={() => { setSelectedFrame(f.frameId); setOriginal(true); setPlaying(false); }}><strong>{f.frameId}</strong> · Δ base {f.baseDelta ?? "incompatible"} · centro {f.centroidShiftPx} px <small>{[...f.errors, ...f.warnings].join(" · ") || "Revisar movimiento y rasgos"}</small></button>)}{report.failures.map(f => <p key={f.frameId}>{f.frameId}: {f.error}</p>)}</div></>}
          <details><summary>Diferencias entre cuadros vecinos</summary>{report?.transitions.map((t, i) => <p key={i}>{t.clipId}: {t.from} → {t.to} · Δ {t.delta ?? "incompatible"}</p>)}</details><h3>Revisión: {frame.id}</h3><p>{reviewCurrent ? `Estado: ${frame.review.status}` : "Sin revisión vigente de este original. Ejecuta el análisis antes de aprobar."}</p><label>Observaciones<textarea value={frame.review.note} onChange={e => edit(c => { c.frames.find(f => f.id === frame.id)!.review.note = e.target.value; })} /></label><div className="portrait-lab-toolbar">{([ ["approved", "Aprobar visualmente"], ["rejected", "Marcar para corregir"], ["pending", "Pendiente"] ] as const).map(([status, label]) => <button key={status} disabled={!original || !evidence} onClick={() => edit(c => { c.frames.find(f => f.id === frame.id)!.review = { status, note: frame.review.note, sha256: evidence!.sha256 }; })}>{label}</button>)}</div><small>La aprobación se asocia al SHA-256 del original analizado. Si cambian los bytes, vuelve a analizar y revisar.</small>
        </div>
      </div>
    </fieldset>
  </section>;
}
