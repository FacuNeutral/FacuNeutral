# Poultry Canvas

Modular 3D poultry farm built with React, Vite, TypeScript and Three.js. Target: a low-poly, isometric scene with a chicken pen, garden, equipment and movable characters.

## Architecture

Each object, assembly, environment effect and UI panel is an independent component. Compose them through scene configuration and typed props so they can be reused and developed in isolation.

Use [React Three Fiber](https://r3f.docs.pmnd.rs/getting-started/introduction) to express Three.js objects as React components; Drei provides camera controls and model helpers. `three`, `@react-three/fiber` (v9, for React 19), `@react-three/drei`, `@react-three/postprocessing` and `postprocessing` are installed.

## Scenes

Two entry scenes share the same viewport (`core/CanvasViewport.tsx`: orthographic isometric camera, orbit controls and shadow maps):

| Scene | File | Purpose |
| --- | --- | --- |
| `Canvas` | `Canvas.tsx` | Normal scene |
| `CanvasSandBox` | `development/CanvasSandBox.tsx` | Testing scene to validate renders in isolation; hosts the Model Test Lab, the sandbox and the scenario editor |

`CanvasSandBox` remembers the last mode (`lab`, `sandbox` or `editor`) in `localStorage` (`poultry-track:canvas-mode`) and opens the Model Test Lab by default. The lab (`development/ModelTestLab.tsx`, `development/lab/`) shows one model on at most 8x8 tiles with fixed views (top, front, back, left, right, bottom, iso; bottom hides ground and background), plain or shader rendering, and a per-model review list (`new`, checked, bug) persisted in the dev server's `.canvas-test/settings.json` under `lab` (not in the browser; a legacy `localStorage` copy is imported once and removed). Every created or modified model is tested there (skill `model-lab-testing`).

General testing settings live in the lab/sandbox header menu "⚙ Configuración" (`development/lab/TestSettingsMenu.tsx`, store `state/canvasTestSettings.ts`): testing mode as a string (`off`, `light`, `normal`, `exhaustive`; default from `VITE_CANVAS_TEST_MODE`) and view mode (`textured`, `uv`, `mesh`, `skeleton`; `uv` is a Blender-like solid view on mid gray; `mesh` and `skeleton` use a soft black background). The dev plugin `vite-plugin-canvas-test.ts` persists them in the git-ignored `canvas/.canvas-test/` folder together with test snapshots and per-model results, which the top-right lab panel lists as group > subgroup > view with OK / False. `node scripts/model-snapshots.mjs` runs the plan of the active mode headless (plans in `development/lab/testPlans.ts`). `Ctrl + Alt + C` anywhere copies a snapshot of the 3D canvas (no UI) to the clipboard (`core/CanvasCaptureBridge.tsx`).

`src/pages/CanvasPage.tsx` (route `/`) picks one with a ternary driven by the Vite variable `VITE_CANVAS_SANDBOX`: `"true"` mounts `CanvasSandBox`; anything else (default `false`) mounts `Canvas`. Set it in `.env`; `.env.example` ships it as `false`. Restart the dev server after changing it. The former landing now lives at `/landing`.

## Structure

Paths below are relative to `canvas/src/application/canvas/`. Proposed layout; create folders as their features are implemented.

```text
src/application/canvas/
├── Canvas.tsx                    # Normal scene (public entry)
├── index.ts                      # Public exports: Canvas, CanvasSandBox
├── core/                         # Renderer, camera, controls, loading, errors
├── scene/
│   ├── FarmScene.tsx              # Composition only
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
├── data/                         # Sensor adapters and simulated fixtures
├── shared/                       # Shared types, materials, hooks, pure helpers
├── assets/
│   ├── models/                   # entities/, environmental/, primary/
│   ├── textures/
│   ├── audio/
│   └── manifest.ts               # Typed asset URLs and metadata
└── development/                  # CanvasSandBox, ModelTestLab + lab/ (catalog, model renderer, camera rig), test-only fixtures, component catalog
```

## Canvas and Scene

- `Canvas` (through `CanvasViewport`) owns one canvas. `FarmScene` mounts terrain, assemblies, entities and environment; HTML UI sits outside the canvas.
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
