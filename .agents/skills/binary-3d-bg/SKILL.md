---
name: binary-3d-bg
description: Create or adapt real Three.js backgrounds rendered entirely as colored 0 and 1 glyphs. Use for binary 3D scenery, the portfolio Fuji and sakura backdrop, or requests to reuse its numeric rendering style with another environment.
---

# Binary 3D backgrounds

Use [the portfolio crop](references/fuji.png) to judge the digit spacing, sunset palette, and placement of the sun relative to the portrait. Treat it as a visual reference only. The foreground portrait, lettering, and navigation stay outside the effect.

## Reuse the renderer

Start in [client/app/main/background](../../../client/app/main/background/). Inspect the current files before adapting them.

- Reuse `SakuraScene.tsx` for the perspective camera, animation clock, particles, and `BinaryPass`. Use `FujiLandscape.tsx` for the original geometry. For a different setting, replace the landscape and its emitters while retaining the rendering pass and controls. Keep the existing Fuji scene available unless the user asks to replace it.
- Build actual meshes with depth, lighting, occlusion, and materials. Use seeded variation from `randomStream.ts` and batch static geometry or instance repeated objects. A photograph, flat scenery on CSS planes, or a text overlay cannot produce this effect.
- Render the environment into a transparent depth-tested WebGL target. Sample the visible color at the center of each character cell. The existing renderer uses three samples per cell axis in the target and a cell width of 0.72 times its height. Keep the final glyph pass at display resolution.
- Draw an antialiased elliptical zero or a stem and flag for one using signed distances in local cell coordinates. Use a stable hash of the cell for digit selection and density. Change the phase only when digit alternation is enabled.
- Write only the digit strokes. Discard empty space and premultiply the output consistently with the canvas. Never fill the rectangular cells or show the solid scene through the gaps. Apply sky color, reflected light, and moving particles through the same glyph mask. Keep the scene behind the subject without a halo.

## Match the Fuji composition

- Leave the middle open for the portrait. Frame the upper left with an upright cherry tree, place the snow peak on the right, and reflect the distant scenery across the lake. Keep the enlarged pale sun low over the forest at roughly 27% of the desktop scene width, above the name. Adapt its depth, radius, and position on narrow screens so the mountain does not hide it.
- Use the shared transform in `treePose.ts` for the lowered canopy and petal origins. Petals drift, tumble, and descend in three dimensions. Keep pointer parallax subtle. For centered pointer coordinates in [-0.5, 0.5], the camera gains are 0.096 horizontally and 0.034 vertically with exponential damping.
- Advance the shared elapsed time by capped frame delta times speed. Pause at zero without resetting the animation. Respect reduced motion and dispose of render targets, geometry, and materials on unmount.

## Integrate and check

Use `BackgroundLab.tsx`, `background.css`, and `useLabPreferences.ts` for the independent background panel and persisted settings. Start from `sceneryDefaults` (7 degree lean, 9 px digits, full density, 1x speed, 100% saturation and opacity, fixed bits). Keep reset local to the background. Preserve pointer access to the foreground and avoid changing the portrait settings.

In this portfolio, check Testing BG and the Isolated cover with all poses and copy enabled. Keep isolated subject inspection clean. Follow AGENTS.md and use `model-lab-testing` for model changes (existing lab ID `portfolio:fuji`). Review the integrated numeric effect at desktop and mobile widths. Check that enlarged digits have transparent gaps, the sun clears the text, particles start at the branches, and settings survive a reload.
