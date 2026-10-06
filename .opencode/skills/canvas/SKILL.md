---
name: canvas
description: "Canvas, Three.js, React Three Fiber, CanvasSandBox, CanvasViewport and canvas/src/application/canvas/**: use when creating, editing or reviewing the 3D canvas, scenes, pieces, objects, entities, assemblies, lighting, weather or assets. Requires reading the canvas README first and keeping it in sync with user-confirmed changes."
---

# Canvas

Adapted from `.github/skills/canvas/SKILL.md` for OpenCode.

The canvas source of truth is the shared README at
[.github/skills/canvas/resources/README.md](../../../.github/skills/canvas/resources/README.md).
Read it before touching the canvas. Keep this single shared copy up to date rather than creating another README.
All project paths below are relative to the repository root.

## When to Use

- Creating or editing files in `canvas/src/application/canvas/**` (scenes, `core`, `scene`, `objects`, `environment`, `ui`, `state`, `data`, `shared`, `assets`, `development`).
- Creating or modifying 3D pieces, assemblies, entities, lighting, weather, assets or previews.
- Editing `canvas/src/pages/CanvasPage.tsx` or the `VITE_CANVAS_SANDBOX` variable.
- Reviewing or deciding the canvas structure, piece contract or build order.

## Reference Images

- The source images used to create the renders are stored in `canvas/assets/reference-render/objetcs/templetes/`, relative to the repository root. Preserve the existing folder spelling.
- Before requesting a local reference file, inspect this directory and open the relevant images to check whether the user's reference is already available. Do not substitute a different image without confirming the match.
- Reference images guide modeling and visual comparison; they are not runtime 3D assets.

## Procedure

1. **Read the whole shared README** with OpenCode's file-reading tool before creating or editing anything in the canvas. Do this on every canvas task, even if it was already read earlier in the conversation: it may have changed.
2. **Plan from the README**: file placement (`Structure`), piece contract (`Piece Contract`), scene rules (`Canvas and Scene`), assets (`Assets`) and order (`Build Order`). Do not invent parallel conventions.
3. **Implement** following those rules. If the user's request contradicts or extends the README, the user's request wins: implement it and note the difference for step 5.
4. **Detect whether the README became outdated.** An update is pending when the change requested by the user:
   - Adds, moves, renames or removes canvas files or folders (including the `Implemented so far` list, if present).
   - Changes or contradicts the architecture, scenes, piece contract, asset rules or build order.
   - Adds or changes a canvas environment variable, route or dependency.
   - Adds new categories or pieces to `Objects` or changes their scope.
5. **Ask before updating.** If an update is pending, finish the requested change first, then use OpenCode's `question` tool with a single question (choices: `Yes, update the README` / `No, leave it as is`) summarizing in one line which section would change.
6. **Update the shared README only if the user confirms**: edit only the affected sections, in English and in the existing concise style, without rewriting unrelated sections. If the user declines, do not touch the README.

## Required Output

- The README was read before any canvas creation or edit.
- The code follows the structure and contracts described in the README, except for what the user explicitly asked to change.
- If the README became outdated: the user was asked and, with their confirmation, it was updated.

## Rules

- Write code, comments and skill documentation in English. UI copy follows the user's requirements.
- Never update the README without asking, not even for minor changes such as an implemented-pieces list.
- Do not ask when the change is already described in the README or does not affect it (for example, an internal bugfix or tweaking a value).
- Keep the README consistent with the code: do not document pieces or folders that do not exist as if they were already implemented.
- If the user edits the README directly, respect its content and do not revert it.
- Do not recreate a README inside `canvas/src/application/canvas/` or this skill: the only copy lives in `.github/skills/canvas/resources/`.

## Checklist

- [ ] I read `.github/skills/canvas/resources/README.md` in full during this task.
- [ ] I placed new files according to `Structure` and followed `Piece Contract`.
- [ ] I checked whether the user's request changes anything documented in the README.
- [ ] If it does, I asked with `question` and updated only after confirmation.
