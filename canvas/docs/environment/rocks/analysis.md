# Rock reconstruction

## Reference analysis and suitability

Conditional admission for a stylized real-time reconstruction. The two supplied illustrations show the same asymmetric cluster: a tall rear boulder, a lower foreground boulder on each side, flat polygonal stone faces, narrow irregular fracture seams, and clipped ground-level feet. The moss variant retains the stone silhouette and adds irregular olive/yellow-green coverage on upward faces and ledges, small angular cushion clumps, and sparse descending patches. Stone and moss are opaque dielectrics with high roughness. Fine mineral grain and moss fibers are intentionally omitted for the requested low-poly style. Hidden backs are inferred, not measured.

## Quality contract

- Three distinct boulders, central height about twice the foreground height; ground pivot at Y=0.
- Closed polygonal fracture cells, broad planar faces, narrow dark cracks; no sphere primitives for the stone bodies.
- Plain and moss variants share precisely the same base stone geometry.
- Surface-conforming moss with an irregular object-space mask and embedded low-poly cushion clumps.
- Deterministic seeds; maximum 10,000 triangles per cluster; one shared geometry/material pair per variant, instanced by the sandbox.
- Required views: front, right, rear, left, plus the sandbox placement.
- Blocking failures: browser errors, non-finite vertices, ground penetration, silhouette collapse on orbit, missing boulders, moss detached from the rock, or triangle budget exceeded.

## Implementation decisions

The rock shell uses seven-sided irregular horizontal rings and a convex hull. A stratified Voronoi split clips that hull into 28/16/14 closed cells. Each cell is inset by 1.9 percent about its centroid to reveal dark fracture faces. Ground vertices keep Y=0. The three bounding scales are [1.43,1.92,1.15], [1.03,0.95,0.88], and [0.98,0.84,0.84]. Exterior and fracture planes use separate vertex colors. Moss tessellation is adaptive (maximum two subdivisions, threshold 0.20 world units); patches offset 0.008 units along the actual face normal. Angular cushions use detail-0 icosahedra. All parts are merged for the repository's instancing contract; this runtime intentionally selects/transforms whole clusters rather than exposing fracture cells for interactive explosion.

## Verification scope

Production build, targeted ESLint, browser error capture, triangle counts, ground bounds, and four-view renders verify the integration. Full-project TypeScript reports existing errors in calendar/chart/resizable components, with none in the changed canvas files. Generic img2threejs generated-factory/pass orchestration and explosion hierarchy gates are not claimed as passed: this is a hand-authored integration into the existing instanced environment model contract. Exact mineral surface texture and pixel-aligned reference fidelity are not claimed.

Final palette correction: exterior stone base #939491, upward-face highlight #bbb7ad, fracture interior #555856. Final triangle counts: 2,564 plain and 5,683 moss. Production build and targeted ESLint pass; browser capture reports zero errors.
