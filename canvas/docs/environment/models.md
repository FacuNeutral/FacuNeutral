# Environment props

Original procedural Three.js geometry based on the project's user-supplied reference:
`assets/reference-render/objetcs/templetes/01-environment-elements.png`.
The image remains a modeling reference and is not loaded by the runtime.

The reconstruction is stylized and low poly. Hidden surfaces and world dimensions are inferred.
All models use Y up, a ground-level root, matte vertex colors and flat normals.

- Rock: rebuilt asymmetric 64-triangle boulder, clipped ground footprint and broad broken planes. Variants: gray stone and irregular moss coverage painted directly on the upper faces.
- Tree: rebuilt eight-sided bent trunk, five tapered buttress roots, nine branching tiers and ninety closed folded leaves with raised midribs. Variants: broad leaves with ten red apples, and lanceolate leaves with ten orange peaches. Both omit fruit stalks and ornaments. Each tree uses 1,760 triangles. References: `tree-apple.png` and `tree-peach.png` in the reference folder (user-supplied illustrations; no external assets).
- Flowers: a bed of nine solid pointed leaves, a six-petal cream bloom and a smaller seven-petal orange bloom, each with a yellow center and green stem. Petals have broad beveled ends.

`createRockModel`, `createTreeModel` and `createFlowersModel` return independent Three.js groups
with shared geometry and materials. The feature folders also export React Three Fiber components
with typed position, rotation, scale and selection props. Each species uses one instanced draw call
in the sandbox. Resources belong to their model modules and are not disposed on instance removal.

The default **Árboles y piedras** preset displays both trees and both rocks together in four editable slots.
The **Entorno** preset contains rock, tree, round-leaf plant, long-leaf plant and flowers,
on flat grass at noon. Five editable slots are supported; placement uses two centered rows.
The flock and farmer presets retain their existing compositions.
Chicken is a single sandbox object with brown, white and rooster variants. Each slot keeps its own
variant; switching away from rooster resets crow to idle. The variant selector appears only for
objects that offer variants. Changing object type resets variant and animation to valid defaults.

Run `node docs/environment/capture-review.mjs [preview-url]` from `canvas` to verify all five
slots, capture front/rear views, and reload each preset. `review-results.json` records the measured
triangle counts and browser errors. `environmentModel.test.ts` checks finite faces, flat normals,
ground pivots, triangle budgets, transformed bounds and resource reuse.

Reconstruction review: `rebuild/capture-models.mjs` captures each variant from four azimuths on a neutral background through the actual sandbox renderer. `rebuild/render-results.json` records bounds, triangle counts and runtime errors. Hidden sides are inferred and the result is a stylized procedural interpretation.
