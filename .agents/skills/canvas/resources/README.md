# Poultry Canvas

Modular 3D poultry farm built with React, Vite, TypeScript and Three.js. Target: a low-poly, isometric scene with a chicken pen, garden, equipment and movable characters.

## Architecture

Each object, assembly, environment effect and UI panel is an independent component. Compose them through scene configuration and typed props so they can be reused and developed in isolation.

Use [React Three Fiber](https://r3f.docs.pmnd.rs/getting-started/introduction) to express Three.js objects as React components; Drei provides camera controls and model helpers. `three`, `@react-three/fiber` (v9, for React 19), `@react-three/drei`, `@react-three/postprocessing` and `postprocessing` are installed.

## Scenes

Two entry scenes share the same viewport (`core/CanvasViewport.tsx`: orthographic isometric camera, orbit controls and shadow maps):

| Scene | File | Purpose |
| --- | --- | --- |
| `Canvas` | `Canvas.tsx` | Saved farm scene; `presentation` disables editing and viewport diagnostics |
| `CanvasSandBox` | `development/CanvasSandBox.tsx` | Testing scene to validate renders in isolation; hosts the Model Test Lab, the sandbox and the scenario editor |

When used without `standalone`, `CanvasSandBox` remembers the last mode (`lab`, `sandbox` or `editor`) in `localStorage` (`poultry-track:canvas-mode`) and opens the Model Test Lab by default. The lab (`development/ModelTestLab.tsx`, `development/lab/`) shows one model on at most 8x8 tiles with fixed views (top, front, back, left, right, bottom, iso; bottom hides ground and background), plain or shader rendering, and a per-model review list (`new`, checked, bug) persisted in the dev server's `.canvas-test/settings.json` under `lab` (not in the browser; a legacy `localStorage` copy is imported once and removed). Every created or modified model is tested there (skill `model-lab-testing`).

General testing settings live in the lab/sandbox header menu "⚙ Configuración" (`development/lab/TestSettingsMenu.tsx`, store `state/canvasTestSettings.ts`): testing mode as a string (`off`, `light`, `normal`, `exhaustive`; default from `VITE_CANVAS_TEST_MODE`) and view mode (`textured`, `uv`, `mesh`, `skeleton`; `uv` is a Blender-like solid view on mid gray; `mesh` and `skeleton` use a soft black background). The dev plugin `vite-plugin-canvas-test.ts` persists them in the git-ignored `canvas/.canvas-test/` folder together with test snapshots and per-model results, which the top-right lab panel lists as group > subgroup > view with OK / False. `node scripts/model-snapshots.mjs` runs the plan of the active mode headless (plans in `development/lab/testPlans.ts`). `Ctrl + Alt + C` anywhere copies a snapshot of the 3D canvas (no UI) to the clipboard (`core/CanvasCaptureBridge.tsx`).

`src/pages/CanvasPage.tsx` (route `/`) uses `VITE_PRODUCTION` (case-insensitive `true`; `.env.example` defaults to `FALSE`). With `TRUE`, it opens **Simulador de entorno**: the saved farm fills the viewport without section navigation, editing, FPS, debugging or page-explorer tools. Restart Vite after changing the variable. The landing remains at `/landing`.

Outside production, `ui/CanvasSectionMenu.tsx` provides the designer, app preview, farm editor, object sandbox, Model Test Lab, debugging and animation editor. Press **Ctrl + Alt + A** three times in succession to enable admin mode and reveal the section toolbar and the designer's preview toggle. Repeat the shortcut three times to disable admin mode. A gap of more than one second interrupts the sequence. Admin mode starts off after each reload.

The `poultry-track:canvas-section` local storage key remembers the development section. A fresh visit opens the designer. A `labModel` query parameter opens the 3D lab, while `portraitLab` opens the raster portrait editor for automated checks. The sandbox mounts with `standalone`, bypassing its legacy saved mode. `VITE_CANVAS_SANDBOX` no longer selects the root view.

## Quick Development Controls

`ui/QuickRenderControls.tsx` mounts from `src/main.tsx` before the asset-cache wait and lazy application import. Its circular buttons stay interactive during application/settings/3D loading. They use a fixed bottom-left overlay, including mobile safe areas, without shrinking or reserving viewport space. Production and routes outside `/` show no controls.

`state/quickRenderSettings.ts` shares controls across startup, viewports and browser automation. Effects select `full` (saved render configuration) or `performance` (all 3D effects off, including infrared, sensor scans and MSAA). Scene loading selects `full`, `functional` (protected farm bounds without exterior outlines) or `off` (unmount the renderer and skip model imports). Preferences persist in `poultry-track:quick-render`; temporary overrides never rewrite scenario geometry or debug defaults.

URL parameters override preferences before importing 3D: `renderMode=off|functional|full`, `effectsMode=full|performance`, and `canvasSection=designer|editor|sandbox|lab|debug|portraits`. The development-only `window.__canvasControls.getState()` / `.set({ sceneMode: "off", effectsMode: "performance" })` API accesses the same live controls, including before application loading completes.

From `canvas/`, use `npm run canvas:control -- --scene off --screenshot .canvas-test/ui.png` for agent UI reviews (no 3D is the CLI default). Complete scenario checks explicitly use `npm run canvas:control -- --scene full --effects full --screenshot .canvas-test/full.png`. Options include `--scene functional`, `--effects performance`, `--section debug`, `--width 390 --height 844`, and `--url` for another dev server. The CLI opens an isolated browser, emits JSON settings/errors/model requests and fails if UI-only mode loads 3D. `--print-url` outputs the startup URL without launching a browser. Performance comparisons still use `npm run test:performance`, which explicitly starts with full scene/effect modes.

The normal viewport HUD uses lightweight `core/ViewportMetrics.tsx` for FPS/page heap and the hardware endpoint for whole-device GPU utilization (%), including other applications. It keeps FPS, zoom, GPU load and only the page JavaScript heap in decimal MB. It does not mount the detailed debug profiler or show GPU frame timing/buffer-memory counters. `Ctrl + Alt + R` hides the HUD and stops sampling/polling; unknown readings remain N/D.

## Environment Presentation and Dialogues

`ui/EnvironmentDesigner.tsx` overlays the saved farm with scenario tabs, step navigation, illustrative sensor details and a dialogue panel. The transparent guide portrait (`canvas/src/assets/images/chat/farmer-v1/`, relative to the repository root) extends above its circular backing and the panel. `src/components/AnimatedPortrait.tsx` plays fully opaque image swaps from the authored portrait JSON; original sources remain in the portrait folder's `originals/` subfolder and runtime PNGs are 300 × 300. `ui/environment-designer.css` handles mobile, tablet and desktop layouts. Scenario navigation activates its saved control profile for the simulated farm; it does not rewrite authored geometry, trigger physical equipment or connect live sensors.

### Portrait Animation Editor

`development/PortraitAnimationLab.tsx` and `portrait-animation-lab.css` provide a dedicated raster portrait section with original/reduced previews, a native-size view, base comparison, playback speed, timeline scrubbing, frame selection/reordering, clip pauses/repeats, cycle ordering and image-review notes. Clip `durationMs` supplies general timing (default 65 ms); optional frame `durationMs` overrides it individually. A reset restores inheritance for all frames. The full-cycle preview includes every configured pause and repetition, with separate direct buttons for the full cycle and isolated clip. Its settings database is `data/portrait-animations.json`, validated by `data/portraitAnimations.ts`; `state/portraitAnimations.ts` loads it for the editor and dialogue. `vite-plugin-portrait-animations.ts` persists validated same-origin edits through `GET`/`PUT /api/portrait-animations` with serialized atomic writes in local development/preview. Static hosting uses the bundled settings; editing requires an equivalent backend.

Every created or modified portrait frame is tested using full-resolution originals through `development/portraitChecks.ts`, regardless of the selected preview resolution. Checks include dimensions, alpha, original hashes, base differences, silhouette centroid drift and neighboring-frame differences. Naturalness still requires visual review. The editor records approval/rejection against the analyzed original SHA-256; generated outputs are not automatically approved. Reports are saved under `.canvas-test/portraits/` through `/api/portrait-animations/report`.

From `canvas/`, `npm run test:portraits` tests registered originals against a running dev server (default `http://127.0.0.1:5173`), saving a JSON report, source-resolution PNG copies, review contact page, editor screenshot and cycle video. `-- --candidate farmer-v1/originals/new-frame.png --character farmer` tests a new original before registration/compression. `npm run test:portraits:watch` queues tests whenever an original PNG is added or modified. Reduced previews are for comparison; they never replace original testing. See the painted-pj skill's `resources/portrait-testing.md` for the per-image review and compression workflow.

Edit `data/environment-story.json` to change the designer's text and flow. It is a bundled JSON content database, not a writable backend. The current scenarios are Tormenta, Entidades, Suministros and Sistema, each with four steps: Sensores, Analizar, Actuar and Resumen (16 dialogues total).

`ui/EnvironmentWeatherCard.tsx` (styles in `ui/environment-weather-card.css`) displays the simulated hour and weather from the active control profile in the upper-right corner of the scene workspace. Its translucent black surface uses a yellow upper border and illustrations for sunny days, pink at dawn, warm peach at sunset, muted blue for cloudy or wet weather, and violet at night. SVG sun, moon and clouds move gently; stars twinkle, rain falls and a lightning bolt appears intermittently during rainy weather. Reduced-motion preferences disable these animations. The card labels the environment as simulated and does not invent temperature readings.

The app toolbar places the minimize button first, followed by the phone/tablet switch and the automatic guide toggle. The open book is crossed out when the guide is off. Opening and minimizing the app slides the toolbar behind the preview between its upper and lower positions. Camera controls sit near the bottom of the scene workspace. Responsive layouts place scenario navigation below the weather card and keep the dialogue above the lower controls.

| Field | Purpose |
| --- | --- |
| `schemaVersion`, `initialScenarioId` | Content version and initial scenario (currently `system`) |
| `narrator` | Speaker ID, displayed guide name and portrait alternative text |
| `ui` | Designer headings, accessible labels, button text, status copy and hints |
| `stages` | Shared stage IDs and labels |
| `scenarios[]` | Stable ID, name, icon key, color, subtitle, illustrative sensor details and ordered steps |
| `initialStepId`, `nextScenarioId` | First step and destination after the scenario ends |
| `steps[]` | Stable ID, `stageId`, `speakerId`, ordered `dialogue` paragraphs and `nextStepId` |

Keep IDs unique within their scope and references valid. Steps reference an existing stage and the configured narrator. `nextStepId: null` finishes a scenario; `nextScenarioId: null` offers a restart at the first scenario in the array. Back follows the preceding array entry, so keep step order consistent with an acyclic `nextStepId` chain. Scenario tabs reset to `initialStepId`; stage buttons open the corresponding step. Icon keys map to React icons in `EnvironmentDesigner.tsx`: `storm`, `camera`, `supplies`, `system` (unknown keys fall back to Settings).

The JSON currently drives the development designer only. Production displays the farm without these overlays.

### Scenario Control Tools

Outside production, the designer's right panel replaces the application placeholder with `ui/ScenarioControlTools.tsx` (styles in `ui/scenario-control-tools.css`). Its profile selector has exactly five options: General, Tormenta, Entidades, Suministros and Sistema. Each profile independently remembers sky weather, wind, fog, hour, infrared mode (off/scanning/result), scan duration/speed and camera motion. Selecting a story scenario activates its profile; the tools selector can preview any profile independently of the dialogue. Mobile/tablet width controls and minimize/restore remain available.

`data/scneraies.json` is the writable control database (spelling intentionally matches the requested database name), separate from `data/scenarios.json`, which owns farm layouts. `data/scenarioControls.ts` validates all five profiles and provides the pure `applyScenarioControls(scene, database, event)` runtime adapter. `state/scenarioControlsStore.ts` loads profiles and the last selected tool profile, previews edits immediately, and serializes automatic saves, including changes made during an in-flight request. Failed loads disable editing; failed saves retain edits and expose a retry button. Browser storage is not used for these settings.

`vite-plugin-scenario-controls.ts` serves `GET`/`PUT /api/scneraies` in Vite development and preview, validates payloads, rejects foreign-origin writes and atomically replaces the JSON. Writes do not trigger a page reload. Static deployments use the JSON bundled at build time; runtime persistence requires an equivalent writable backend.

Production mounts no tools and uses General regardless of the last development selection. `Canvas` accepts `controlProfile="storm"` (or `entities`, `supplies`, `system`, `general`) so a production event controller can apply the corresponding saved settings as events occur. No live event source is connected yet; step-specific automation remains future integration. Environment overrides never alter the editor's farm database.

## Debugging

Performance tests use `npm run test:performance -- --out .canvas-test/performance/before.json` from `canvas/` against a running local server. `scripts/canvas-performance.mjs` opens debugging in an isolated Chromium session, warms up, and saves raw readings, session peaks, capture statistics, hardware samples, scenario, settings and rendering environment as JSON. `--baseline before.json` adds a comparison with workload/environment mismatch checks. The debug view exposes its current unrounded readings as `window.__canvasDebug` only while mounted (`development/debug/debugTelemetry.ts`). See [performance-testing.md](performance-testing.md) for the optimization workflow and measurement limits.

`CanvasViewport` exposes a separate full-screen debugging view (`development/debug/CanvasDebugMode.tsx`) from the normal scene and scenario editor. Its always-visible card reports FPS, DPR, total scene triangles, triangles and draw calls per frame (including extra passes), texture and geometry counts, p95 frame time, and stalls above 50 ms. Texture memory is a resource count, not megabytes.

Every live metric except FPS has a red maximum column for the current debugging session. `metricPeaks.ts` ignores missing/invalid measurements and tracks native readings per GPU. “Reiniciar máximos” starts a new baseline from the currently displayed readings; maxima are telemetry and are not written to the settings JSON.

Live values use green through 50%, yellow above 50%, orange from 70% and red from 85% of a known capacity (`metricSeverity.ts`). GPU utilization uses 100%, VRAM uses the reported device capacity, JS heap uses Chromium's heap limit, and CPU/GPU/p95 timing uses the 16.67 ms budget for 60 FPS. Temperature uses the driver-reported GPU slowdown threshold, read with `nvidia-smi -q -d TEMPERATURE` and cached for five minutes. Unknown capacities (including geometry/resource counts) remain neutral; historical peaks are never treated as capacities. FPS uses reversed bands: green at 55+, yellow at 45+, orange at 30+ and red below 30. The card keeps large FPS isolated at the top, emphasizes load/memory next, and puts general scene counters last.

The load block measures main-thread frame time from the first canvas callback through its last render submission, and asynchronously samples full-frame GPU time with `EXT_disjoint_timer_query_webgl2` when supported. These timings are milliseconds per frame, not hardware utilization percentages. It also shows the minimum RAM represented by unique geometry/instance buffers and the optional Chromium JavaScript heap estimate; the latter is shared with the page and cannot isolate canvas memory.

`GET /api/canvas-debug/hardware` reads installed NVIDIA sensors through a fixed, read-only `nvidia-smi` command (`canvas-hardware.ts`), with a 2-second timeout, shared 3-second cache and no persistent process. GPU utilization, used/total VRAM and temperature describe each whole device, including other applications. Polling runs while debugging or the normal viewport HUD is mounted and pauses in hidden tabs; missing sensors, unsupported timer queries and failed readings display N/D rather than zero. This endpoint is available in the local development and preview servers.

The menu controls DPR, terrain texture quality, shadow resolution and post-processing MSAA. It independently disables object layers, type/structure groups, generated vegetation, individual lighting/post-processing/weather effects, decorated ground, water, and border/coast rocks and grasses. Plain ground uses a texture-free green diagnostic surface; disabled water becomes solid ground. These render overrides never delete or rewrite scenario objects.

Debugging controls persist automatically in the physical `canvas/public/canvas-debug.json`, with separate `current` and `defaults` configurations. `vite-plugin-canvas-debug.ts` exposes the validated, serialized `/api/canvas-debug` endpoint in the development and preview servers; it atomically replaces the JSON. No debug controls are stored in browser storage. Static hosting needs an equivalent writable backend for these controls.

`CanvasDebugSettingsProvider.tsx` loads the project configuration before mounting either entry scene. `debugRenderStore.ts` shares edits immediately across modes and falls back to the bundled JSON when no local API is available. Shared terrain adapters, object appearance gates and effect wrappers apply the same overrides to standalone previews; the editor filters render inputs while retaining its complete authored object list for edits.

“Guardar como default” promotes the current controls to the saved restoration baseline. “Restaurar original” restores that baseline and saves it as the current configuration. “Desactivar todos los checks” disables every layer, object/generated group, effect and terrain-decoration checkbox, keeping numeric rendering controls unchanged. Leaving debugging keeps every render adjustment active in the normal Canvas, scenario editor, sandbox previews and Model Test Lab, including after a reload. Only explicit restoration changes them back to the saved default. Loading and saving failures are shown in the menu, and exiting waits for the last successful save.

## Scenario Optimization

The scenario editor's **Optimization** mode sits beside Terreno, Objetos and Global. `ui/OptimizationControls.tsx` edits the optional scenario field `optimization`, validated in `data/scenarioSchema.ts` and saved with the scenario, including undo/redo. Older scenarios use `DEFAULT_OPTIMIZATION` from `scene/optimization.ts`.

Optimization is selected manually and never changes with camera zoom, orbit or pan. `scene/optimization.ts` defines four fixed policies:

| Mode | DPR | Rendering |
| --- | --- | --- |
| Default | 1.25 | Full terrain and objects |
| Full view | 1 | Full terrain and objects |
| Optimized | 1.25 | Protected terrain and objects, plus persistent violet outlines of every exterior object, including the house |
| Full zoom | 1.5 | Protected terrain and objects, without exterior outlines |

The panel configures the selected mode, line color (default violet `#a855f7`), line width (default 2.5 screen pixels, adjustable from 1 to 6), and protected tile bounds. Older scenarios and legacy zoom-based optimization settings resolve to Default; obsolete thresholds and DPR arrays are discarded by validation. Complete scenarios use the selected mode's DPR; isolated model previews retain their existing DPR behavior. Controls persist with the scenario and support undo/redo.

The default protected rectangle follows non-metal enclosures with one tile of margin, clamped to the scene bounds. Scenarios without those enclosures protect the entire map. Explicit bounds override this selection and remain clamped to the map. Objects whose tile footprints intersect the protected rectangle stay fully rendered, including boundary pieces. Houses use their origin tile instead: an exterior house that merely grazes the protected boundary must still become an outline or disappear with the other exterior objects.

`scene/useSceneOptimization.ts` supplies full or protected render bounds according to the selected mode. Reduced modes remove exterior terrain, its base and decorations using transient render inputs without changing the authored scenario. Exterior objects leave the original render batches, including their animations and lights. Optimized outlines remain present even when their supporting terrain is absent; Full zoom omits them entirely.

`scene/SceneOptimization.tsx` renders all exterior outlines in one thick-line batch with full opacity and depth testing disabled. It converts sparse CPU envelopes (boxes and a sixteen-triangle house silhouette) into edge coordinates, then discards the temporary surface geometry. Only simplified line buffers reach the GPU: no filled ghost surfaces, original exterior meshes or their textures are mounted for the outlines. The residency hook disposes previously tracked geometry and texture GPU allocations only when no mounted mesh references them; CPU asset caches remain available when returning to a full-view mode. Shared resources used by protected objects remain resident.

The Model Test Lab includes `optimization:transition` for the persistent house outline. Performance comparisons must record the selected mode and account for its DPR and scene workload; fewer objects alone do not establish an FPS improvement.

## Structure

Paths below are relative to `canvas/src/application/canvas/`. Proposed layout; create folders as their features are implemented.

```text
src/application/canvas/
├── Canvas.tsx                    # Normal scene (public entry)
├── index.ts                      # Public exports: Canvas, CanvasSandBox
├── core/                         # Renderer, camera, controls, loading, errors
├── scene/
│   ├── FarmScene.tsx              # Composition only
│   ├── optimization.ts           # Manual modes and protected bounds
│   ├── useSceneOptimization.ts   # Manual render masks and GPU residency
│   ├── SceneOptimization.tsx     # Batched persistent thick outlines
│   ├── config/                   # Typed placements, grid, environment presets
│   ├── terrain/                  # Terrain.tsx: cube tiles (grass, dirt, stone, soil) with per-tile type and height; flat/mountains/ridges relief
│   └── assemblies/               # ChickenPen, Garden, WaterSystem, FeedingSystem
├── objects/
│   ├── entities/                 # chicken/, farmer/: movement + animation
│   ├── environmental/            # rock/, tree/, shrub/, grass-tuft/, flowers/
│   └── primary/                  # Farm structures and functional equipment
├── environment/
│   ├── atmosphere.ts             # Per-scenario "Ambiente" defaults (shaders, ground dust, wind particles)
│   ├── effects/                  # Post-processing: AO, sunlight/grade, bloom, vignette, tone mapping, film grain, FXAA, ground dust
│   ├── lighting/                 # Ambient, sunlight, lamp illumination
│   ├── particles/                # Instanced GPU wind particles (leaves, straw, grass, dust, pollen); rain, hail
│   └── weather/                  # wind.ts (shared deterministic wind), day/rain presets, fog
├── ui/                           # Menu, HUD, inspector, alerts, loading overlay
├── state/                        # Selection, weather, simulation controls
├── data/                         # Sensor adapters, fixtures and environment-story.json
├── shared/                       # Shared types, materials, hooks, pure helpers
├── assets/
│   ├── models/                   # entities/, environmental/, primary/
│   ├── textures/
│   ├── audio/
│   └── manifest.ts               # Typed asset URLs and metadata
└── development/                  # CanvasSandBox, ModelTestLab + lab/ (catalog, model renderer, camera rig), test-only fixtures, component catalog
```

## Canvas and Scene

- `Canvas` (through `CanvasViewport`) owns one WebGL canvas. `FarmScene` mounts terrain, assemblies, entities and environment; HTML UI sits outside the canvas.
- Outside production, `CanvasPage` keeps `core/PersistentCanvasProvider.tsx` mounted across section changes. `core/persistentViewportContext.ts` registers each active viewport's layout and props; `CanvasViewport` moves the same renderer host into that layout. Designer, farm editor and debugging share the WebGL context and the keyed `EditorScene` instance for the same scenario, without restarting loading. Scene settings and editor interactivity still update normally; selecting a different scenario starts its loading session.
- Sandbox and Model Test Lab use independent viewports. While testing or editing raster portraits, the shared farm viewport stays mounted in a hidden, measurable host with its frame loop and controls paused; returning resumes it. The debugging action “Recrear canvas y liberar caché” explicitly replaces the shared renderer and restarts loading.
- Across page reloads, `core/persistentSceneCache.ts` remembers successful preparations in IndexedDB (`poultry-track:3d-scenes`, store `prepared`). The key hashes the initial scenario, debug settings, terrain texture quality and appearance tuning together with the renderer revision. Matching sessions skip construction points, presentation delays and hologram departure; asset parsing, shader preparation, texture uploads and rendered-frame checks still run in the new WebGL context. Live edits do not remount a running scene; failed preparations invalidate their saved record.
- `src/main.tsx` initializes storage and registers `public/canvas-assets-sw.js` before importing eager model loaders, with a bounded startup wait. The worker persists model and texture responses in Cache Storage (`poultry-track:3d-assets:<revision>`); production uses cached responses first, while development revalidates mutable asset URLs and falls back to cached responses when offline. HTML, scripts, writable APIs and partial range requests bypass this cache. Unsupported or denied storage falls back to ordinary loading.
- `vite-plugin-canvas-cache.ts` computes the revision when Vite starts or builds from canvas source/configuration contents, dependency lockfile contents and binary asset size/modification time. New revisions remove older preparation records and asset caches. Scenario or render-setting changes produce a different preparation key. “Recrear canvas y liberar caché” also clears both persistent stores before recreating the renderer. From `canvas/`, `node scripts/canvas-cache-check.mjs <dev-server-url>` verifies real browser persistence, changed-scenario invalidation, offline asset recovery and manual clearing without a model test.
- The loading card (`core/loadingSession.tsx`) displays a live GLB hologram from `core/LoadingHologram.tsx`: continuous grounded Y-axis rotation starting from the front, four emitters with twelve surface-targeted laser beams each, progress-driven construction, surface UV circles, rising light bands and periodic distortion. Its small offscreen render uses the existing viewport WebGL context and copies into the card's 2D canvas. Resources are released when loading finishes. The lab entry `loading:hologram` previews the same model and effects.
- Assemblies compose smaller pieces: `WaterSystem` combines tank, support, pipe and trough. Objects do not import their parent assembly.
- Keep placement in scene data: stable IDs, grid coordinates, rotation and variants. Use Y-up, one shared tile size and consistent world units.
- Place the pen left and garden right, at the same ground level, with one connecting gate and a closed outer fence. Use cutaway walls for visibility.
- Tile size is `TILE_SIZE` (1.5 units, `scene/terrain/terrain.types.ts`): one chicken fills one tile. Terrain is limited to `MAX_TILES` (40) per side and tile (0, 0) sits at the origin.
- Pass sensor readings through typed adapters. Label simulated data and show actuator changes only after confirmation.

## Objects

| Category | Initial pieces |
| --- | --- |
| Entities | Chicken, farmer; independently controlled movement and animation |
| Environmental | Rock, tree, shrub, grass tuft, flowers, crop plants |
| Primary | Walls, fences, gate, house, raised bed, nesting box, eggs, perch, water tank, pipe, drinking trough, feed hopper, feed trough, wall lamp, fan, electrical box, water indicator |

Keep physical lamps in `objects/primary`; their light effects belong to `environment/lighting`. Eggs are props, not movable characters.

The optional scenario field `atmosphere` (editor Global → "Ambiente") toggles the post-processing stack (`environment/effects`, one balanced "Intensidad" slider mapped in `sceneEffectLevels.ts`) and the wind particles (`environment/particles/WindParticles.tsx`, "Cantidad" and "Viento"). Particle direction, size, opacity and mix are automatic presets in `windParticlePresets.ts`; both systems read the same wind from `environment/weather/wind.ts`. `atmosphere.weather` ("Clima del cielo": clear, overcast, rainy; tuned in `weather/weatherMode.ts`) tints the sky and dims the sun; rainy also adds `particles/Rain.tsx` streaks and a very soft `weather/RainFog.tsx` haze; hail and hailstorm (hail + rain) add `particles/Hail.tsx`, a capped pool of bouncing stones that land anywhere on ground except enclosures and vanish 5 s after landing. The optional scenario field `hailZones` (tile key → `allow`/`block`, painted by holding the click in the Global → Ambiente panel) lets violet cells restrict hail to themselves and red cells block it.

The same panel exposes independent `atmosphere.effects.grain` ("Grano fino de película") and `atmosphere.effects.smoothing` ("Suavizado de bordes") sliders in [0, 1]. Defaults are 0.18 and 0.75; zero disables the respective finish, while the viewport retains its base antialiasing. `SceneEffects.tsx` applies FXAA after tone mapping and fine monochrome grain last. These finishes follow the shaders toggle.

`atmosphere.groundDust` ("Polvo sobre el suelo" → "Neblina suave") independently controls a subtle low haze in [0, 1], defaulting to 0.18; zero removes it. `environment/effects/GroundDust.tsx` reconstructs visible positions from depth and samples a terrain height field to keep wind-drifted dust close to land, excluding missing cells and submerged ground. It adapts to daylight and works with any weather, including when the other shaders or wind particles are disabled. `resolveAtmosphere` supplies defaults for older scenarios while preserving explicit zero values. All three controls persist with scenario settings and support editor undo/redo.

## Piece Contract

```text
objects/entities/chicken/
├── Chicken.tsx                   # Local-origin model and rendering
├── Chicken.types.ts              # Typed props and events
├── useChickenMotion.ts           # Local behavior, when needed
└── Chicken.preview.tsx           # Isolated fixtures
```

- Accept typed transforms, variants and explicit state; emit callbacks such as `onSelect(id)`. Avoid hardcoded scene positions or sibling lookups.
- Keep transient animation local and use frame delta for movement. Store shared application state separately; avoid React state updates every frame.
- Pieces may depend on `shared` and the asset manifest. Only scene composition connects objects, environment and UI.
- Secondary animations (e.g. farmer `blink`, `mouth`; `useFarmerSecondary.ts`) are always on by default, run together with the main clip and are toggled independently through a `secondary` prop. The sandbox exposes them in their own "Animaciones secundarias" toggle group, separate from the main animation selector.
- Preview each piece using a shared camera/light rig with mock props; UI previews use a regular DOM container. Include an assembly preview before full-scene integration.

## Assets

- Use GLB models with consistent scale, ground-level pivots, named meshes and animation clips for chicken/farmer. Use lowercase kebab-case filenames.
- Import feature assets through `manifest.ts` using Vite-resolved URLs. Clone model instances where needed; do not mutate cached models or dispose shared resources per instance.
- Reuse geometry/materials. When the same model appears more than once (trees, rocks, fences, tiles, eggs, etc.), render it with Three.js `InstancedMesh` (one draw call per geometry/material pair) instead of separate meshes/clones. Set per-instance transforms with `setMatrixAt` (and colors with `setColorAt`), flag `instanceMatrix.needsUpdate`, and give a fixed `count` sized to the maximum. Use `<Instances>`/`<Merged>` from Drei for GLB models with several meshes. Only fall back to individual meshes for pieces that need independent animation, skeletons or per-instance materials (chicken, farmer). Load models behind a loading fallback and expose load failures.
- Record source/license and dimensions alongside assets. Reference PNGs guide modeling; they are not runtime 3D models.
- Terrain tile textures live in `assets/textures/<type>/` and are listed in `manifest.ts` per quality (`low`, `full`), each with `top` and `side` variant arrays (currently grass: `grassTileTextures`, variants reuse one image). The chosen quality is the `state/terrainTextureQuality.ts` store (terrain menu "Calidad de texturas"); `Terrain.tsx` and the illustrated `ModularTerrain.tsx` (grass tops, vegetation grass and grass walls) pick top and side variants per tile randomly (stable hash). Hue and brightness per texture group (`grass` now) are shader uniforms in `state/terrainTextureTuning.ts` (`tuneTerrainMaterial`), edited with `ui/TextureTuningControls.tsx`; apply `tuneTerrainMaterial(material, group)` to any new textured terrain material. Other ground types still use procedural textures.
- Existing references: [farm scene](../../../../canvas/assets/Imagen%20de%20ChatGPT%203%20oct%202026,%2008_22_00.png) and [environment pieces](../../../../canvas/assets/reference-render/objetcs/templetes/01-environment-elements.png).


## Build Order

1. Viewport, orthographic camera, grid terrain and piece preview.
2. Environmental objects, structures and pen/garden assemblies.
3. Water/feed equipment, chicken and farmer animation.
4. Lighting, weather, UI and sensor integration.

Before integrating a piece, check its pivot, scale, multiple instances, independent props and cleanup in its preview.
