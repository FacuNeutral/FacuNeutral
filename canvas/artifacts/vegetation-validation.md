# Decorated terrain validation

Implemented 13 selectable terrain decorations from the supplied references, with four internal states for grass, tomatoes and wheat (22 combinations). Flower types and the mixed meadow have a fixed appearance. These are stylized procedural models, not exact image reconstructions.

The terrain inspector previews the selected type, state and orientation. Botanical painting preserves existing elevations and profiles. Plain surface painting removes the decoration. Terrain cell schema stores vegetation and growth independently of ground texture variants. Both terrain renderers support batched vegetation; the editor routes decorated cells through the modular terrain renderer.

## Verification

- Production build: passed.
- Relevant Vitest checks: 35 passed, one unrelated river scenario comparison excluded. Command: `node node_modules/vitest/vitest.mjs run src/application/canvas/scene/terrain/vegetationPlacements.test.ts src/zustand/editor/editor.store.test.ts src/application/canvas/scene/terrain/modularTerrain.test.ts --testTimeout=15000 -t '^(?!.*preserves all objects).*'`.
- Browser checks: 13 types, 22 previews, 14 rendered plant batches on a painted test map, no page errors. Includes placement followed by undo/redo. Script: `node scripts/check-terrain-vegetation.mjs`; defaults to port 8082 and intercepts scenario API requests so test changes are not saved to the project.
- Images: `vegetation-<type>-<stage>.png`, `vegetation-editor.png`, `vegetation-painted-map.png`.
- Global TypeScript check still reports errors in the unchanged calendar, chart and resizable UI components. No errors were reported for the terrain changes.
- The excluded river test compares the current edited main scenario against another scenario with a different object inventory. Those scenario data were not changed by this task.

## Reference mapping

Reference images already exist in `assets/reference-render/objetcs/terrain-vegetation/`, including `isolated-flowers/`. Grass maps to clipped, medium, tall and leaning states. Tomatoes map to seedling, flowering, green fruit and ripe fruit. Wheat maps to sparse, full, leaning and partially harvested states; harvested plants use actual stubble alongside uncut plants.

The canvas skill README was left unchanged pending the explicit confirmation required by that skill.
