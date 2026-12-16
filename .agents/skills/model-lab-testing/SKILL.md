---
name: model-lab-testing
description: Test every newly created or modified 3D model (pieces, entities, objects, variants) in the exclusive Model Test Lab of the canvas, only when the testing mode is on. Use right after creating or editing any model, and when the user asks to test, preview or review a model.
---

# Model Lab Testing

The Model Test Lab is the only testing surface for models. It opens by default with `VITE_CANVAS_SANDBOX=true` (the app remembers the last mode: lab, sandbox or editor, in `localStorage`).

## Gate: check the testing mode first

Before any create/update test, run from `portfolio/`: `node scripts/model-snapshots.mjs --status`. It prints one string, read from `VITE_CANVAS_TEST_MODE` in the physical `portfolio/.env` (the ⚙ Configuración menu in the lab header writes it there):

| Mode | What the agent must do after creating or editing a model |
| --- | --- |
| `off` | Nothing. Skip every model test, in the lab and in the browser. Do not run the script. |
| `light` | Minimum proof that it works: one front render without shaders. |
| `normal` | Enough for the edit, not exhaustive: UV in all 7 views, textured with lights (front, right, iso), base lighting with shaders (iso). Pass `--animations a,b` only for animations touched by the edit, and only when the model really animates. |
| `exhaustive` | Full model: textured day render (Día) in all 7 views without shaders; UV in all 7 views; weather (Tarde, Lluvioso) and shader effects only in iso, never from several angles (shaders: one iso render with effects on); animations only when requested or when the model needs them, each with 4 shots (front and right, textured and skeleton). Result must match the expected quality. |

Only one mode is active at a time. Never turn a mode on or off yourself; the user controls it.

## Only shoot what makes sense\n\n- Skeleton screenshots exist only inside animation shots. Never take them for static models (walls, fences, props that never move).\n- Do not request animations unless the user asked for them or the model clearly needs them (characters, animals, moving parts); otherwise skip animation and skeleton shots.\n\n## When to Use

- Right after creating a model or variant, and after every edit to one, only if the mode is not `off`.
- Do not write unit tests, extra previews or other test harnesses for models.

## Lab at a glance

- Files: `portfolio/app/poultry-track/use-cases/canvas/development/ModelTestLab.tsx` and `development/lab/` (`labCatalog.ts`, `LabModel.tsx`, `LabCameraRig.tsx`, `testPlans.ts`, `LabViewModeEffects.tsx`, `LabTestPanel.tsx`, `TestSettingsMenu.tsx`, `labTestApi.ts`); settings store in `state/canvasTestSettings.ts`; dev endpoints in `portfolio/vite-plugin-canvas-test.ts`.
- One model on a floor of at most 8x8 tiles, fixed views (keys `1`-`7`): top, front, back, left, right, bottom, iso. Bottom view removes the ground and sky.
- Render modes: "Sin efectos" and "Con shaders". View modes (settings menu): textured, `uv` (Blender-like solid view: flat-shaded light gray-lavender model with dark face edges on a mid-gray `#6b6b6b` background, no textures), and `skeleton` (ghost wireframe plus bones or pivot hierarchy). There is no mesh/wireframe mode. `skeleton` uses a soft black background (`#232323`); all modes use a neutral white studio light.
- Top-right panel lists every screenshot of the selected model as group > subgroup > view with a thumbnail (click to enlarge) and OK / False / Pendiente. `Ctrl + Alt + C` anywhere copies a snapshot of the 3D canvas (no UI) to the clipboard.
- Left list badge: `new`, `ok` (✔ Checked) or `bug` (🐞 Bug / imperfección). The user reviews with those buttons; never change review state.

## Procedure

1. Check the gate above. If `off`, stop testing here.
2. Register the model: add its object to `LAB_OBJECTS` in `labCatalog.ts` for a new object type, or its variant to `SANDBOX_VARIANTS` (`scene/config/sandboxVariants.ts`). If it needs a render branch, add it to `LabModel.tsx`. Expose animations in `sandboxAnimationOptions` (`ui/SandboxControls.tsx`).
3. Make sure the dev server runs (`npm run dev` in `portfolio/`). Take the screenshots with `node scripts/model-snapshots.mjs --model <lab model id> [--animations ...]` (mode is read automatically; `--mode` forces one only when the user asks). It runs headless, no browser control needed, and writes snapshots to `portfolio/.canvas-test/snapshots/<model>/` and results to `portfolio/.canvas-test/results/<model>.json`.
   - **Creating a model:** add `--fresh` and take the full plan of the mode.
   - **Editing a model, or retaking after a correction:** retake only the affected shots with `--views front,iso`, `--viewmodes uv,textured` or `--only <test ids>`. Snapshots are never deleted: a retake overwrites the same id, so the lab list always keeps every screenshot taken.
4. **You are the judge; there are no unit or automated tests.** The script only takes screenshots and leaves each one `PENDING`. Open every PNG with the image viewer and compare it with the reference illustrations in `portfolio/assets/reference-render/`: shape and face/edge flow in the solid `uv` view, textures, shape, proportions, base lighting, pivots, scale, missing faces, inverted normals, animation glitches. Record your verdict for each image with `node scripts/model-snapshots.mjs --set <model id> <test id> ok|false "reason"`, so the lab panel shows it.
5. Use what you see as feedback to refine the model: fix the code, retake only the shots affected by the fix (step 3), and judge them again. Stop when the result matches the reference and the expected quality.
6. Leave the project so opening it shows the lab (`VITE_CANVAS_SANDBOX=true` in `portfolio/.env`). New models stay as `new` for the user to review.

## Browser exceptions

Control the browser (open the lab, select the model, use the views) only for: a specific spot where an error is not visible in the snapshots, or a close-up of one part of the object (for example the farmer's shoes). Everything else uses snapshots.

## Rules

- Keep `.canvas-test/` temporary and git-ignored.
- Keep the lab limited to testing: no gameplay or scene editing features.
- Keep the 8x8 tile maximum (`LAB_MAX_TILES`).
- User-facing lab text is Spanish; code and comments are English.