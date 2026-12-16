---
name: canvas
description: "Always read the 3D canvas README before editing the canvas. Covers scenes, assets, rendering and the app tour. Use for Three.js, React Three Fiber, Canvas, CanvasSandBox, CanvasViewport, pieces, entities, lighting, weather, app/poultry-track/use-cases/canvas/**, or dashboard changes that could affect the tour. Also use for project Gaussian noise dissolves, including ruido gaussiano or ruido de gassio."
---

# Canvas

The 3D canvas README lives inside this skill, at [resources/README.md](resources/README.md) (not in `portfolio/app/poultry-track/use-cases/canvas/`), and is the source of truth for the canvas. This skill requires reading it before touching the canvas and keeping it up to date when the user asks for something that changes it.

## When to Use

- Creating or editing files in `portfolio/app/poultry-track/use-cases/canvas/**` (scenes, `core`, `scene`, `objects`, `environment`, `ui`, `state`, `data`, `shared`, `assets`, `development`).
- Creating or modifying 3D pieces, assemblies, entities, lighting, weather, assets or previews.
- Editing `app/poultry-track/use-cases/CanvasSimulation.tsx` or the `VITE_CANVAS_SANDBOX` variable.
- Reviewing or deciding the canvas structure, piece contract or build order.
- Changing the dashboard layout, navigation, controls or story stages covered by the app tour.

## Reference Images

- The source images used to create the renders are stored in `portfolio/assets/reference-render/objetcs/templetes/`, relative to the repository root. Preserve the existing folder spelling.
- Before requesting a local reference file, inspect this directory and open the relevant images to check whether the user's reference is already available. Do not substitute a different image without confirming the match.
- Reference images guide modeling and visual comparison; they are not runtime 3D assets.

## Performance Optimization

When the user requests canvas performance analysis or optimization, read [resources/performance-testing.md](resources/performance-testing.md). Use `portfolio/scripts/canvas-performance.mjs` to collect the debugging panel's raw telemetry before and after changes, under matching conditions. Report measured changes and unavailable metrics; do not infer improvements from screenshots or object counts alone. Performance capture does not replace the Model Test Lab when a model is changed.

For recurring GPU utilization spikes after entering debugging, read [resources/gpu-utilization-cycles.md](resources/gpu-utilization-cycles.md) for the observed case, power-state hypothesis and follow-up checks.

## Gaussian Noise Dissolve

When the user mentions "ruido gaussiano", "ruido de gassio", "Gaussian noise", or a noise fade/dissolve, use the project's granular alpha-mask dissolution. This phrase refers to the established transition rather than Gaussian blur or decorative grain.

- References: `portfolio/app/poultry-track/use-cases/canvas/ui/ScenarioPortrait.tsx`, `IntroductionBackdrop.tsx`, and `IntroductionLoadingStatus` in `SensorIntroduction.tsx`.
- For small UI elements, reuse the portrait SVG chain: seeded `feTurbulence` (`fractalNoise`, frequency `.85`, one octave, seed `17`), noise red channel mapped to alpha, `feComponentTransfer` with alpha slope `22`, then `feComposite` with `SourceGraphic` and operator `in`. Animate the alpha intercept from `1` to `-22` to dissolve; reverse it to reveal. Use unique filter IDs.
- For large surfaces, follow the backdrop's precomputed noise texture to avoid evaluating full-surface turbulence every frame.
- Keep outgoing content mounted until dissolution completes, cancel animation frames on cleanup, and respect reduced motion. Loading bars first reach 100%, then dissolve; retain actual loading/error semantics.
- Validate UI dissolves with the renderer off. Enable 3D only when the requested effect belongs to the scene.

## Effect Validation

When changing visual effects (including infrared scanning/result, lighting, weather or post-processing), validate them in the running application with `effectsMode=full` and the relevant effect active. Use `npm run canvas:control -- --scene full --effects full` as the starting configuration, and verify `window.__canvasControls.getState().effectsMode === "full"` before capturing evidence. Exercise the reported scenario, animation and camera movement; inspect screenshots or video for alignment and rendering defects. Performance mode and isolated WebGL/unit tests may supplement this check, but cannot replace it or establish that the application defect is fixed. If application loading prevents validation, report that limitation and do not claim visual success. UI-only changes still use `renderMode=off`; this requirement applies only when changing effects.

## Procedure

1. **Read the whole README** ([resources/README.md](resources/README.md)) with the available file-reading tool before creating or editing anything. Do this on every canvas task, even if it was already read earlier in the conversation: it may have changed.
2. **Plan from the README**: file placement (`Structure`), piece contract (`Piece Contract`), scene rules (`Canvas and Scene`), assets (`Assets`) and order (`Build Order`). Do not invent parallel conventions.
3. **Implement** following those rules. If the user's request contradicts or extends the README, the user's request wins: implement it and note the difference for step 5.
4. **Detect whether the README became outdated.** An update is pending when the change requested by the user:
   - Adds, moves, renames or removes canvas files or folders (including the `Implemented so far` list).
   - Changes or contradicts the architecture, scenes, piece contract, asset rules or build order.
   - Adds or changes a canvas environment variable, route or dependency.
   - Adds new categories or pieces to `Objects` or changes their scope.
5. **Ask before updating.** If an update is pending, finish the requested change first, then ask the user a single question (choices: `Yes, update the README` / `No, leave it as is`) summarizing in one line which section would change.
6. **Update the README only if the user confirms**: edit only the affected sections, in English and in the existing concise style, without rewriting unrelated sections. If the user declines, do not touch the README.

## Required Output

- The README was read before any canvas creation or edit.
- The code follows the structure and contracts described in the README, except for what the user explicitly asked to change.
- If the README became outdated: the user was asked and, with their confirmation, it was updated.

## Rules

- Never update the README without asking, not even for minor changes such as the `Implemented so far` list.
- Do not ask when the change is already described in the README or does not affect it (for example, an internal bugfix or tweaking a value).
- Keep the README consistent with the code: do not document pieces or folders that do not exist as if they were already implemented.
- If the user edits the README directly, respect its content and do not revert it.
- Do not recreate a README inside `portfolio/app/poultry-track/use-cases/canvas/`: the only copy lives in `resources/`.

## Checklist

- [ ] I read `.agents/skills/canvas/resources/README.md` in full during this task.
- [ ] I placed new files according to `Structure` and followed `Piece Contract`.
- [ ] I checked whether the user's request changes anything documented in the README.
- [ ] If it does, I asked the user and updated only after confirmation.

## App Tour Verification

After changing the dashboard layout, navigation, controls or story stages, verify the app tour with `renderMode=off` at phone and tablet sizes. Keep stable, unique `data-tour-target` IDs for cues in `portfolio/app/poultry-track/use-cases/dashboard/config/dashboard-tour.json`. Update the JSON and its targets together when a destination changes. Compare the cue order and destinations across layouts. Check that stage transitions preserve the hand and app scroll, and that a new scenario or a stage change after manual navigation starts at Mi Granja. Check that pointer, keyboard and wheel input hold the hand in place and that the next cue restores its authored route and scroll after the operator stops. Verify the header toggle across stage changes and reloads. When changing cue timing, confirm elapsed-time gates against the corresponding events in the live canvas.

From `portfolio/`, run `node scripts/dashboard-tour-check.mjs http://127.0.0.1:8081` against the development server for the responsive navigation and input checks. Review the hand motion and target alignment at normal playback speed.
