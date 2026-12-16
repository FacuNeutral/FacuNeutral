# Walls, fences and main scene

The supplied kit is an architectural, repeated-module object reference. Five distinct silhouettes are visible: a plaster wall, a wall return, a two-rail fence, a fence return and an eight-plank gate. Square timber posts have warm orange facets, raised caps and dark round fasteners. Plaster is opaque cream with restrained triangular color variation. The gate carries two iron hinge straps, hinge barrels, pins and a ring latch. Hidden rear joinery is inferred; this is a stylized low-poly reconstruction, not exact geometry extraction.

The pencil scene is a placement reference: two adjoining empty rectangular pens, high walls on the back and outer side of the left pen, low fences on all exposed sides, three houses outside the pens and a continuous raised tiled floor. The revised main scene enlarges the enclosed footprint from 108 to 324 m², relocates the single gate to the back-right exterior segment and installs a 6 m wide, 2.4 m tall double gate at the divider. Both doors toggle open/closed on click; the two large leaves swing about opposite hinges. The left pen uses dirt, the right garden uses grass, and exterior stone paths join the house doors and the relocated gate. Existing house and terrain models are reused.

## Quality contract

- Preserve all five kit silhouettes and the two-rail spacing.
- Ground every variant at local Y=0; use a shared three-meter post span.
- Represent timber, plaster and hardware with separate named component ranges.
- Include post caps, bolts, plank seams, rear gate braces, straps, hinge pins and a ring latch.
- Preserve the main perimeter structure with one exterior gate and one double-leaf connecting gate.
- Share merged geometries across instances; preserve part picking and exploded inspection through the existing primary model factory.
- Verify sandbox selectors, default main composition, finite geometry, gate support invariance and browser runtime errors.

## Verification limits

Screenshots and a browser report accompany this implementation. The full img2threejs generated-factory pass pipeline has not been completed or certified; its local state remains pending. Materials use the project's shared matte vertex-colored material, including hardware, so metallic response is approximate. Single-image hidden surfaces and pencil-scene dimensions are inferred.


## Grid alignment revision

The divider and perimeter now follow half-tile boundaries derived from `MAIN_GRID` and `gridEdge`, while terrain classification uses those same integer tile ranges. The pen is 8 × 12 tiles (216 m², +33.3% from 162 m²; the closest full three-meter module to +30%), and the garden is 12 × 12 tiles (324 m², exactly double). The double gate has a single three-meter span. Walls and both double-gate leaves are 1.92 m high, 20% below the earlier 2.4 m. House access paths remain at integer tile centers. `main-top.png` records the perpendicular view used to inspect floor boundaries.
