---
name: model-lab-testing
description: Test every newly created or modified 3D model (pieces, entities, objects, variants) in the exclusive Model Test Lab of the canvas. Use right after creating or editing any model, and when the user asks to test, preview or review a model.
---

# Model Lab Testing

The Model Test Lab is the only testing surface for models. It opens by default with `VITE_CANVAS_SANDBOX=true` (the app remembers the last mode: lab, sandbox or editor, in `localStorage`).

## When to Use

- Right after creating a model or variant, and after every edit to one.
- Do not write unit tests, extra previews or other test harnesses for models, and do not spend time on other testing for them. Use the lab and look at the result.

## Lab at a glance

- Files: `canvas/src/application/canvas/development/ModelTestLab.tsx` and `development/lab/` (`labCatalog.ts`, `LabModel.tsx`, `LabCameraRig.tsx`).
- One model on a floor of at most 8x8 tiles, fixed views (keys `1`-`7`): top, front, back, left, right, bottom, iso. The camera zooms in as far as the model allows; "Encuadrar" refits it.
- Bottom view removes the ground and the sky background (plain neutral color) so the underside is visible.
- Two render modes: "Sin efectos" (plain) and "Con shaders" (post-processing stack).
- Left list shows every model with a badge: `new` (not reviewed), `ok` (✔ Checked) or `bug` (🐞 Bug / imperfección). The user reviews with those two buttons; never change review state for them.

## Procedure

1. Register the model: add its object to `LAB_OBJECTS` in `labCatalog.ts` when it is a new object type, or add its variant to `SANDBOX_VARIANTS` (`scene/config/sandboxVariants.ts`) so it appears automatically. If the object needs a render branch, add it to `LabModel.tsx`. If it has animations, expose them in `sandboxAnimationOptions` (`ui/SandboxControls.tsx`).
2. Make sure the dev server runs (`npm run dev` in `canvas/`) and open the lab in the browser (select the new model in the list).
3. Check the model visually in the views that matter: at minimum iso, top, one side and bottom; use "Con shaders" once for materials. Look for floating or sunken pivots, wrong scale, missing faces, inverted normals and animation glitches.
4. Fix what you find and re-check only the affected views. Stop when the model looks right; do not add other tests.
5. Leave the project so opening it shows the lab (`VITE_CANVAS_SANDBOX=true` in `canvas/.env`, and no stored mode other than `lab`). New models stay as `new` for the user to review.

## Rules

- Keep the lab limited to testing: no gameplay or scene editing features.
- Keep the 8x8 tile maximum (`LAB_MAX_TILES`).
- User-facing lab text is Spanish; code and comments are English.
