# General Rules

- Write code, comments and skills in English. The exception is the application's user-facing writing (UI copy), which is not forced to English unless the user says so.
- Avoid long responses when the session request is finished. Always end with a short summary of bullet points of what was done and, if an action is needed, a question.

## Project guidance

- Maintain project instructions and skills in `AGENTS.md` and `.agents`.
- Use [dashboard-illustrations](.agents/skills/dashboard-illustrations/SKILL.md) for SVG card illustrations in the corral style.
- `.github` is no longer used for project guidance. Do not update it or run either skill synchronization workflow unless the user explicitly requests it.

## Model testing

- Run AI interface reviews and quick UI/design checks with `?renderMode=off` (no 3D renderer or model loading), unless the check requires the 3D scene. Enable 3D explicitly only for scene, model, or rendering checks.
- From `portfolio/`, use `npm run canvas:control -- --scene off --screenshot .canvas-test/ui.png` for an isolated UI check (the CLI defaults to no 3D). Add `--url http://localhost:8081` when needed and `--width 390 --height 844` for mobile.
- For full scenario/render checks, explicitly use `npm run canvas:control -- --scene full --effects full --screenshot .canvas-test/full.png`. Use `--scene functional` for the protected farm area or `--effects performance` to disable all 3D effects. `--section debug` opens debugging; performance measurements still use `npm run test:performance`.
- Startup URL controls are `renderMode=off|functional|full`, `effectsMode=full|performance` and `canvasSection=designer|editor|sandbox|lab|debug|portraits`. They override stored preferences before 3D imports. In browser automation, `window.__canvasControls.getState()` and `.set({ sceneMode: "off", effectsMode: "performance" })` inspect/change the same controls, including during application startup.
- Development controls must stay interactive from startup through UI/scene loading and use fixed overlays without reserving viewport space. Normal HUD GPU load means driver-reported whole-device utilization (%); keep only the page heap memory line in decimal MB, without debug GPU frame timings or buffer-memory counters.

- Whenever a 3D model is created or modified, test it live with the `model-lab-testing` skill (the canvas Model Test Lab). Do not create other tests for models.
