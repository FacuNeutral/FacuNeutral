import { Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import { Canvas } from "@react-three/fiber";
import { Box, ChevronRight, Feather, Fence, Flower2, Globe, House, Layers, Leaf, Lightbulb, Mountain, PanelRightClose, PanelRightOpen, Plus, Save, Search, Sprout, TreePine, UserRound, Waves, Wind, X } from "lucide-react";
import CanvasViewport from "../core/CanvasViewport";
import EditorScene, { EditorModels } from "../scene/EditorScene";
import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import type { SceneObject } from "../data/scenarioSchema";
import { SANDBOX_VARIANTS } from "../scene/config/sandboxVariants";
import { editorLayer, footprint, isStructure, snapPosition } from "../scene/config/editorPlacement";
import { sandboxDimensions } from "../scene/config/sandboxSizing";
import { resolvedAnimation } from "../shared/editorAnimations";
import { AtmosphereControls, LightingControls, TerrainControls, PenLitterControls } from "./EditorEnvironmentControls";
import EditorObjectControls from "./EditorObjectControls";
import { mountSensorOnNearbyWall } from "../scene/config/sensorPlacement";
import { mountLanternOnNearbyPost } from "../scene/config/lanternPlacement";
import EditorDock from "./EditorDock";
import OptimizationControls from "./OptimizationControls";
import { PAINT_TEXTURES, SOILS, TERRAIN_TOOLS, type GlobalPanel } from "./editorToolOptions";
import { useEditorShortcuts } from "./useEditorShortcuts";
import "./scenario-editor.css";
import { MODULAR_TILES, type ModularTileId } from "../scene/terrain/modularTilePresets";
import { vegetationStages } from "../shared/terrainVegetation";
import ModularTilePreview from "../development/ModularTilePreview";

const TYPES = [
   { type: "path-lantern", label: "Farolas", category: "Estructuras", icon: Lightbulb },
   { type: "enclosure", label: "Paredes y cercas", category: "Estructuras", icon: Fence }, { type: "house", label: "Casas", category: "Estructuras", icon: House },
   { type: "supply-system", label: "Agua y maíz", category: "Equipamiento", icon: Waves }, { type: "nesting-box", label: "Nidales", category: "Equipamiento", icon: Box },
   { type: "sensor-01", label: "Sensor IoT 01", category: "Equipamiento", icon: Box },
   { type: "sensor-02", label: "Sensor IoT 02", category: "Equipamiento", icon: Box },
   { type: "sensor-camera", label: "Cámara IoT", category: "Equipamiento", icon: Box },
   { type: "crop-cover", label: "Toldo de cultivo", category: "Equipamiento", icon: Sprout },
   { type: "duck", label: "Pato", category: "Personajes", icon: Feather },
   { type: "chicken", label: "Aves", category: "Personajes", icon: Feather }, { type: "farmer", label: "Granjera", category: "Personajes", icon: UserRound },
   { type: "tree", label: "Árboles", category: "Entorno", icon: TreePine }, { type: "rock", label: "Rocas", category: "Entorno", icon: Mountain },
   { type: "bags-chest", label: "Cofre de toallas", category: "Entorno", icon: Box },
   { type: "chicken-cage", label: "Cofre cerrado", category: "Entorno", icon: Box },
   { type: "fan", label: "Ventilador", category: "Entorno", icon: Wind },
   { type: "feathers-bag", label: "Bolsa de plumas", category: "Entorno", icon: Feather },
   { type: "rack", label: "Estante de almacén", category: "Entorno", icon: Layers },
   { type: "straw-stack", label: "Pila de paja", category: "Entorno", icon: Mountain },
   { type: "tools", label: "Herramientas", category: "Entorno", icon: Box },
   { type: "flowers", label: "Flores", category: "Entorno", icon: Flower2 }, { type: "round-leaf", label: "Hojas redondas", category: "Entorno", icon: Leaf },
   { type: "long-leaf", label: "Hojas largas", category: "Entorno", icon: Sprout }, { type: "cube", label: "Cubo", category: "Pruebas", icon: Box },
] as const;

function Thumbnail({ object }: { object: SceneObject }) {
   const host = useRef<HTMLDivElement>(null);
   const [visible, setVisible] = useState(false);
   useEffect(() => {
      const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); } });
      if (host.current) observer.observe(host.current);
      return () => observer.disconnect();
   }, []);
   const d = sandboxDimensions(object), b = footprint(object);
   const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ, d.height * object.size, 0.5);
   const center: [number, number, number] = [(b.minX + b.maxX) / 2, d.height * object.size / 2, (b.minZ + b.maxZ) / 2];
   return <div ref={host} className="editor-thumbnail" aria-hidden="true">
      {visible && <Canvas orthographic frameloop="demand" dpr={1} camera={{ position: [center[0] + 8, center[1] + 6, center[2] + 8], zoom: 35 / span }} gl={{ antialias: true }} onCreated={({ camera }) => camera.lookAt(...center)}>
         <ambientLight intensity={2} /><directionalLight position={[5, 10, 5]} intensity={3} />
         <Suspense fallback={null}><EditorModels objects={[object]} /></Suspense>
      </Canvas>}
   </div>;
}

export default function ScenarioEditor() {
   useEditorShortcuts();
   const s = useEditorStore(), scene = s.db.scenarios.find((entry) => entry.id === s.scenarioId)!;
   const [search, setSearch] = useState("");
   const [panel, setPanel] = useState<GlobalPanel>(() => {
      try {
         const panel = localStorage.getItem("poultry-track:editor-panel");
         if (panel === "hour" || panel === "lighting" || panel === "atmosphere" || panel === "defaults") return panel;
      } catch { /* Storage may be unavailable. */ }
      return "terrain";
   });
   useEffect(() => {
      try { localStorage.setItem("poultry-track:editor-panel", panel); } catch { /* Storage may be unavailable. */ }
   }, [panel]);
   const [inspectorOpen, setInspectorOpen] = useState(false);
   const [inspectorWidth, setInspectorWidth] = useState<number | null>(() => {
      try {
         const width: unknown = JSON.parse(localStorage.getItem("poultry-track:editor-inspector-width") ?? "null");
         return typeof width === "number" && Number.isFinite(width) && width >= 240 ? width : null;
      } catch { return null; }
   });
   useEffect(() => {
      try { localStorage.setItem("poultry-track:editor-inspector-width", JSON.stringify(inspectorWidth)); } catch { /* Storage may be unavailable. */ }
   }, [inspectorWidth]);
   const inspectorRef = useRef<HTMLElement>(null);
   const resizeStart = useRef<{ x: number; width: number } | null>(null);
   const resizeInspector = (width: number) => setInspectorWidth(Math.round(Math.max(240, Math.min(width, window.innerWidth - 56))));
   const [confirmDefaults, setConfirmDefaults] = useState(false);
   const selected = s.draft ?? scene.objects.find((object) => object.id === s.selectedId);
   const catalog = TYPES.find((type) => type.type === s.catalogType)!;
   const variants = SANDBOX_VARIANTS[s.catalogType] ?? [{ id: undefined, label: catalog.label }];
   const disabled = !s.ready || s.dragging || s.busy;
   useEffect(() => {
      void useEditorStore.getState().load();
      const beforeUnload = (event: BeforeUnloadEvent) => {
         const state = useEditorStore.getState();
         if (state.revision !== state.savedRevision) event.preventDefault();
      };
      window.addEventListener("beforeunload", beforeUnload);
      return () => { window.removeEventListener("beforeunload", beforeUnload); void useEditorStore.getState().save(); };
   }, []);
   const setLayer = (layer: "objects" | "structures") => {
      s.clearSelection(); s.set({ layer, catalogType: layer === "structures" ? "enclosure" : "tree" }); setSearch("");
   };
   const panelChange = (next: GlobalPanel) => { setPanel(next); s.set({ litterPaint: "off", lanternEdit: false }); if (window.matchMedia("(max-width: 800px)").matches) setInspectorOpen(true); };
   const chooseModel = (variant: SceneObject["variant"]) => {
      s.set({ navigationTool: "edit", objectTool: "move" });
      if (selected) { s.replaceSelected(s.catalogType, variant); return; }
      const object: SceneObject = { id: crypto.randomUUID(), object: s.catalogType, variant, position: [0, 0, 0], rotation: 0, free: s.catalogType === "path-lantern" || s.catalogType === "sensor-01" || s.catalogType === "sensor-camera", size: 1, ...scene.defaults?.[s.catalogType] };
      object.position = snapPosition(object, 0, 0); s.set({ draft: mountSensorOnNearbyWall(scene, mountLanternOnNearbyPost(scene, object)), selectedId: null }); setInspectorOpen(false);
   };
   return <div className="scenario-editor">
      <header className="editor-header">
         <div className="editor-heading"><Box size={23} strokeWidth={1.5} /><h1>Edición de escenarios</h1><ChevronRight size={16} />
            <select aria-label="Escenario" disabled={s.busy || s.dragging} value={s.scenarioId} onChange={(event) => s.selectScenario(event.target.value as typeof s.scenarioId)}>{s.db.scenarios.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select>
         </div>
         <div className="editor-header-actions">
            <button className="editor-button editor-save" disabled={!s.ready || s.busy || s.dragging} onClick={() => void s.save()}><Save size={15} /><span>Guardar</span></button>
            <button className="editor-button" disabled={s.busy || s.dragging} onClick={async () => { await s.save(); const state = useEditorStore.getState(); if (state.savedRevision !== state.revision) return; s.clearSelection(); s.set({ editing: false }); }}><X size={15} /><span>Salir</span></button>
            <button className="editor-button editor-inspector-toggle" aria-label={inspectorOpen ? "Cerrar inspector" : "Abrir inspector"} aria-expanded={inspectorOpen} onClick={() => setInspectorOpen(!inspectorOpen)}>{inspectorOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}</button>
         </div>
      </header>
      <div className="editor-workspace" style={{ "--editor-inspector-width": inspectorWidth === null ? undefined : `${inspectorWidth}px` } as CSSProperties}>
         <div className="editor-viewport">
            <CanvasViewport loadingScene={scene} controlsEnabled={!s.dragging && !s.draft} onPointerMissed={() => { if (s.navigationTool === "edit" && !s.draft) s.clearSelection(); }}><EditorScene key="farm-scene" scene={scene} interactive /></CanvasViewport>
            <div className="editor-scene-status"><span className={s.revision !== s.savedRevision ? "is-pending" : ""} />{s.revision !== s.savedRevision ? "Cambios pendientes" : "Escenario guardado"}</div>
            <EditorDock key={`${s.scenarioId}-${s.mode}`} scene={scene} selected={selected} panel={panel} onPanelChange={panelChange} />
         </div>
         <div className="editor-inspector-resize" role="separator" tabIndex={0} aria-label="Cambiar ancho del menú de ajustes" aria-orientation="vertical" aria-valuemin={240} aria-valuenow={inspectorWidth ?? undefined}
            onPointerDown={event => {
               if (event.button !== 0) return;
               event.preventDefault();
               resizeStart.current = { x: event.clientX, width: inspectorRef.current!.getBoundingClientRect().width };
               event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => { const start = resizeStart.current; if (start) resizeInspector(start.width + start.x - event.clientX); }}
            onPointerUp={event => { resizeStart.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
            onPointerCancel={() => { resizeStart.current = null; }}
            onLostPointerCapture={() => { resizeStart.current = null; }}
            onKeyDown={event => {
               if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
               event.preventDefault();
               resizeInspector(inspectorRef.current!.getBoundingClientRect().width + (event.key === "ArrowLeft" ? 20 : -20));
            }} />
         <aside ref={inspectorRef} className={`editor-inspector ${inspectorOpen ? "is-open" : ""}`} aria-label="Inspector de edición">
            <div className="editor-segments editor-inspector-sizes" aria-label="Ancho del menú de ajustes">
               <button aria-pressed={inspectorWidth === null} onClick={() => setInspectorWidth(null)}>Small</button>
               <button aria-pressed={inspectorWidth === 420} onClick={() => setInspectorWidth(420)}>Mobile · 420px</button>
               <button aria-pressed={inspectorWidth === 768} onClick={() => setInspectorWidth(768)}>Tablet · 768px</button>
            </div>
            <div className="editor-inspector-title">{s.mode === "terrain" ? <Layers size={23} /> : s.mode === "global" ? <Globe size={23} /> : <Box size={23} />}<div><h2>{s.mode === "optimization" ? "Optimization" : s.mode === "terrain" ? "Terreno" : s.mode === "global" ? "Ajustes globales" : "Objetos y estructuras"}</h2><p>{s.mode === "optimization" ? "Modos manuales de rendimiento" : s.mode === "terrain" ? "Edición por baldosas" : s.mode === "global" ? "Afectan todo el escenario" : "Selecciona, coloca y transforma"}</p></div></div>
            <p role="status" className="editor-persistence-status">{s.status}</p>
            {!s.ready && <button className="editor-button" onClick={() => void s.load()}>Reconectar al proyecto</button>}
            <fieldset disabled={disabled} className="editor-inspector-content">
               {s.mode === "optimization" && <OptimizationControls scene={scene} />}
               {s.mode === "terrain" && <>
                  { <section className="editor-card">
                     <h3>Terrenos decorados y piezas</h3>
                     <ModularTilePreview id={s.terrainPreset === "paint" ? "bank" : s.terrainPreset} orientation={s.terrainOrientation} growth={s.terrainGrowth} />
                     <label>Pieza<select aria-label="Tile modular" value={s.terrainPreset} onChange={(e) => s.set({ terrainPreset: e.target.value as ModularTileId | "paint", terrainTool: "paint", navigationTool: "edit" })}>
                        <option value="paint">Pintar superficie actual</option>{MODULAR_TILES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                     </select></label>
                     {vegetationStages(s.terrainPreset) && <label>Crecimiento / recorte<select aria-label="Estado de vegetación" value={s.terrainGrowth} onChange={event => s.set({ terrainGrowth: +event.target.value as 0 | 1 | 2 | 3 })}>
                        {vegetationStages(s.terrainPreset)!.map((label, i) => <option key={label} value={i}>{i + 1} · {label}</option>)}
                     </select></label>}
                     <label>Orientación<select aria-label="Orientación del tile" value={s.terrainOrientation} onChange={(e) => s.set({ terrainOrientation: +e.target.value as 0 | 90 | 180 | 270 })}>
                        {[0, 90, 180, 270].map((angle) => <option key={angle} value={angle}>{angle}°</option>)}
                     </select></label>
                     <p className="editor-info">Haz clic para colocar. Elevar y bajar conservan el perfil; restaurar recupera la pieza del mapa original.</p>
                  </section>}
                  <section className="editor-card">
                     <h3>Minilagos aleatorios</h3>
                     <label>Fauna<select aria-label="Fauna del minilago" value={s.lakePopulation} onChange={event => s.set({ lakePopulation: event.target.value as typeof s.lakePopulation })}>
                        <option value="random">Aleatoria</option><option value="empty">Sin animales</option><option value="frog">Con rana</option><option value="fish">Con peces</option>
                     </select></label>
                     <label>Tamaño<select aria-label="Tamaño del minilago" value={s.lakeRadius} onChange={event => s.set({ lakeRadius: +event.target.value })}>
                        <option value="2">Pequeño · hasta 5 × 5</option><option value="3">Mediano · hasta 7 × 7</option><option value="4">Grande · hasta 9 × 9</option>
                     </select></label>
                     <button className="editor-button" aria-pressed={s.terrainTool === "lake"} onClick={() => s.set({ terrainTool: "lake", navigationTool: "edit" })}>Insertar minilago aleatorio</button>
                     <p className="editor-info">Haz clic para insertar un lago con pendiente suave. Cada inserción cambia su forma; Deshacer lo elimina.</p>
                  </section>
                  <section className="editor-card">
                     <h3>Cuadrantes seleccionados · {s.selectedTerrain.length}</h3>
                     <p className="editor-info">Seleccionar (S) marca sin pintar. Shift + clic agrega o quita cuadrantes. Elige una herramienta para aplicarla al grupo.</p>
                     <button className="editor-button" disabled={!s.selectedTerrain.length || s.terrainTool === "select"} onClick={() => s.applyTerrain(s.selectedTerrain)}>Aplicar a selección</button>
                     <button className="editor-button" disabled={!s.selectedTerrain.length} onClick={() => s.set({ selectedTerrain: [] })}>Limpiar selección</button>
                  </section>
                  <section className="editor-card editor-terrain-summary">
                     <div className="editor-summary-row"><span>Herramienta</span><strong>{TERRAIN_TOOLS.find((tool) => tool.id === s.terrainTool)?.label}</strong></div>
                     <div className="editor-summary-row"><span>Suelo del pincel</span><strong><span className={`editor-soil soil-${s.terrainType}`} />{s.terrainPreset !== "paint" ? MODULAR_TILES.find(([id]) => id === s.terrainPreset)?.[1] : PAINT_TEXTURES.find(texture => texture.type === s.terrainType && texture.textureVariant === s.terrainTextureVariant)?.label ?? SOILS.find((soil) => soil.id === s.terrainType)?.label}</strong></div>
                     <div className="editor-summary-row"><span>Pincel</span><strong>{s.brushRadius * 2 + 1} × {s.brushRadius * 2 + 1}</strong></div>
                     {(s.terrainTool === "raise" || s.terrainTool === "lower") && <div className="editor-summary-row"><span>Altura por clic</span><strong>{s.terrainTool === "lower" ? "−" : "+"}0,5</strong></div>}
                  </section>
                  <p className="editor-info">Elige una herramienta en la barra inferior y haz clic sobre el terreno. Los objetos siguen la altura de su baldosa.</p>
                  <button className="editor-button" onClick={() => { s.clearSelection(); s.set({ mode: "global", navigationTool: "camera" }); setPanel("terrain"); }}>Configurar terreno base<ChevronRight size={14} /></button>
               </>}
               {s.mode === "global" && <>
                  {(panel === "hour" || panel === "lighting") && <LightingControls scene={scene} />}
                  {panel === "atmosphere" && <AtmosphereControls scene={scene} />}
                  {panel === "terrain" && <><TerrainControls scene={scene} /><PenLitterControls scene={scene} /></>}
                  {panel === "defaults" && <section className="editor-card">
                     <h3><SettingsIcon />Valores iniciales por tipo</h3>
                     <label>Tipo<select aria-label="Tipo para ajustes globales" value={s.catalogType} onChange={(event) => { s.set({ catalogType: event.target.value as typeof s.catalogType }); setConfirmDefaults(false); }}>{TYPES.map((type) => <option key={type.type} value={type.type}>{type.label}</option>)}</select></label>
                     <EditorObjectControls object={{ id: "defaults", object: s.catalogType, variant: SANDBOX_VARIANTS[s.catalogType]?.[0]?.id, position: [0, 0, 0], rotation: 0, free: false, size: 1, ...scene.defaults?.[s.catalogType] }} onChange={(patch) => {
                        const defaults = scene.defaults?.[s.catalogType] ?? { size: 1, animation: resolvedAnimation({ object: s.catalogType, variant: SANDBOX_VARIANTS[s.catalogType]?.[0]?.id }) };
                        const scan = s.catalogType === "sensor-camera" && (patch.cameraScanAngle !== undefined || patch.cameraScanThickness !== undefined)
                           ? { cameraScanAngle: patch.cameraScanAngle ?? defaults.cameraScanAngle ?? 42, cameraScanThickness: patch.cameraScanThickness ?? defaults.cameraScanThickness ?? .008 } : null;
                        s.patchScenario({ defaults: { ...scene.defaults, [s.catalogType]: { ...defaults, ...patch, ...scan } },
                           ...(scan ? { objects: scene.objects.map(object => object.object === "sensor-camera" ? { ...object, ...scan } : object) } : {}) });
                     }} sizeBase={scene.defaults?.[s.catalogType]?.sizeBase ?? 1} onBaseChange={(size) => s.setSizeBase(s.catalogType, size)} />
                     <p className="editor-info">Se usan al crear o reemplazar modelos.</p>
                     {confirmDefaults ? <div className="editor-confirm"><p>Aplicar a {scene.objects.filter((object) => object.object === s.catalogType).length} objetos de este tipo.</p><button className="editor-button" onClick={() => { s.applyDefaults(s.catalogType); setConfirmDefaults(false); }}>Aplicar</button><button className="editor-button" onClick={() => setConfirmDefaults(false)}>Cancelar</button></div> : <button className="editor-button" disabled={!scene.defaults?.[s.catalogType]} onClick={() => setConfirmDefaults(true)}>Aplicar a existentes</button>}
                  </section>}
               </>}
               {s.mode === "placement" && <>
                  {selected ? <section className="editor-card">
                     <h3>{s.draft ? "Objeto en colocación" : "Objeto seleccionado"}</h3>
                     <div className="editor-selected-model"><Thumbnail object={{ ...selected, position: [0, 0, 0], rotation: 0 }} /><div><strong>{TYPES.find((type) => type.type === selected.object)?.label}</strong><p>{SANDBOX_VARIANTS[selected.object]?.find((variant) => variant.id === selected.variant)?.label ?? selected.variant}</p></div><button className="editor-icon-button" aria-label="Deseleccionar objeto" onClick={s.clearSelection}><X size={14} /></button></div>
                     <h4>Transformación</h4><EditorObjectControls object={selected} onChange={s.patchSelected} sizeBase={scene.defaults?.[selected.object]?.sizeBase ?? 1} onBaseChange={(size) => s.setSizeBase(selected.object, size)} />
                     <div className="editor-coordinates">{(["X", "Y", "Z"] as const).map((axis, index) => <label key={axis} className={`axis-${axis.toLowerCase()}`}>{axis}<input aria-label={`Posición ${axis}`} type="number" step={index === 1 ? selected.object === "sensor-camera" ? 0.05 : 0.5 : selected.free ? 0.1 : 1.5} min={index === 1 ? -10 : -100} max={index === 1 ? 30 : 100} value={+selected.position[index].toFixed(3)} onChange={(event) => { const position: SceneObject["position"] = [...selected.position]; position[index] = +event.target.value; s.patchSelected({ position }); }} /></label>)}</div>
                     {selected.object === "sensor-01" && <p className="editor-info">Al acercarlo a una pared, se fija a su superficie con el centro al 60 % de la altura y el frente hacia afuera.</p>}
                     {selected.object === "path-lantern" && <p className="editor-info">Al acercarlo a una reja metálica, el farol se coloca automáticamente sobre el poste más cercano.</p>}
                     <p className="editor-info">Rotación {selected.rotation}° · {isStructure(selected) ? "Estructura: cuadrícula y giros de 90°" : selected.free ? "Movimiento libre" : "Movimiento en cuadrícula"}</p>
                     {["gate", "double-gate", "metal-gate"].includes(selected.variant ?? "") && <label className="editor-check"><input type="checkbox" checked={!!selected.open} onChange={(event) => s.patchSelected({ open: event.target.checked })} />Puerta abierta</label>}
                  </section> : <div className="editor-empty"><Box size={28} /><p>Selecciona un objeto de la escena o agrega uno del catálogo.</p></div>}
                  <section className="editor-card">
                     <h3>Catálogo<button className="editor-icon-button" aria-label="Agregar un nuevo objeto" title="Deseleccionar para agregar" onClick={s.clearSelection}><Plus size={16} /></button></h3>
                     <div className="editor-segments"><button aria-pressed={s.layer === "objects"} onClick={() => setLayer("objects")}>Objetos</button><button aria-pressed={s.layer === "structures"} onClick={() => setLayer("structures")}>Estructuras</button></div>
                     <label className="editor-search"><Search size={15} /><input aria-label="Buscar objetos" placeholder="Buscar objetos…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
                     <div className="editor-category-grid">{TYPES.filter((type) => (selected || s.layer === editorLayer({ object: type.type })) && type.label.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map(({ type, label, icon: Icon }) => <button key={type} className={s.catalogType === type ? "is-active" : ""} aria-pressed={s.catalogType === type} onClick={() => s.set({ catalogType: type })}><span><Icon size={23} strokeWidth={1.5} /></span><small>{label}</small></button>)}</div>
                     <h4>{catalog.label} · Variantes</h4>
                     {selected && <p className="editor-info">Elige una variante para reemplazar el seleccionado. + agrega un objeto nuevo.</p>}
                     <div className="editor-variant-grid">{variants.map(({ id, label }) => {
                        const object: SceneObject = { id: "preview", object: s.catalogType, variant: id, position: [0, 0, 0], size: 1, rotation: 0, free: false };
                        return <button key={`${s.catalogType}-${id ?? "default"}`} className={selected?.object === s.catalogType && selected.variant === id ? "is-active" : ""} onClick={() => chooseModel(id)}><Thumbnail object={object} /><small>{label}</small></button>;
                     })}</div>
                  </section>
                  <section className="editor-card"><h3>Vista y capas</h3><label className="editor-check"><input type="checkbox" checked={s.isolated} onChange={(event) => s.set({ isolated: event.target.checked })} />Ocultar la otra capa</label></section>
                  <details className="editor-card"><summary>Objetos del escenario ({scene.objects.length})</summary><div className="editor-object-list">{scene.objects.filter((object) => editorLayer(object) === s.layer).map((object, index) => <button key={object.id} aria-pressed={s.selectedId === object.id} onClick={() => { s.select(object.id); s.set({ navigationTool: "edit" }); }}>{TYPES.find((type) => type.type === object.object)?.label} · {object.variant ?? index + 1}</button>)}</div></details>
               </>}
               <details className="editor-card editor-project-tools" onToggle={(event) => { if (event.currentTarget.open) void s.listBackups(); }}><summary>Proyecto e historial<span>{s.past.length + s.future.length}/200</span></summary><button className="editor-button" onClick={() => void s.backup()}>Crear backup</button><label>Restaurar backup<select aria-label="Backup" value={s.backupName} onChange={(event) => s.set({ backupName: event.target.value })}><option value="">Seleccionar backup</option>{s.backups.map((name) => <option key={name} value={name}>{name}</option>)}</select></label><p className="editor-info">Restaura todos los escenarios. Antes se respalda el estado actual.</p><button className="editor-button" disabled={!s.backupName} onClick={() => void s.restore(s.backupName)}>Restaurar todos los escenarios</button></details>
            </fieldset>
         </aside>
      </div>
   </div>;
}

function SettingsIcon() { return <Box size={16} />; }

