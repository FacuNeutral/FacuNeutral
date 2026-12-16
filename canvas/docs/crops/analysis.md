# Crop plant reconstruction

Reference: `assets/reference-render/objetcs/templetes/08-crops.png`, user-provided stylized botanical props. Intended use: reusable real-time environmental herbs, no external mesh or texture.

## Observation

- Classification: two organic botanical compound objects; confidence 1.0. Matte opaque foliage, non-metallic, triangular low-poly surfaces.
- Round-leaf plant: dense rosette, width slightly greater than height, roughly twelve overlapping convex oval/spatulate leaves. Narrow embedded leaf roots expand into broad rounded lobes; tallest leaf is behind the inner rosette. Lower lateral leaves splay close to the ground.
- Long-leaf plant: open radial fan, height approximately equal to width, about eleven lanceolate blades. Upright inner blades and arched outer blades originate in one compact basal crown. Midribs form raised creases, silhouettes taper continuously to pointed tips.
- Hierarchy: plant root -> inner/outer leaf whorls -> individually named leaf meshes -> triangular facets and folded ridges. Leaf roots overlap at the origin, with no exposed woody stem, flowers, pot, or soil mesh.
- Surface: inferred roughness 0.88, metalness 0.0. Leaf albedo spans deep green, grass green, lime and yellow-green. Lighting contributes additional dark basal cavities and bright upper-facing planes. No patterned finish to project.
- Identity features: rounded versus pointed tips; thick convex versus folded ribbon sections; layered rosette versus arched fan; asymmetric leaf heights; common ground crown; triangulated green facets; lime distal surfaces; dark proximal surfaces; no exposed stalk.
- Uncertainty: rear leaves, undersides, exact leaf count and physical scale are hidden. Rear foliage is inferred using the same radial growth grammar, explicitly a stylized approximation rather than an exact mesh recovery.

## Quality contract

Two independently reusable plants, approximately one 1.5-unit terrain tile wide; Y-up and ground-level pivots. Preserve rounded/lanceolate silhouette, embedded roots, distinct leaf layers and pointed curved blades from front, sides and rear. Each leaf is a closed triangulated volume, not a billboard or an ellipsoid placeholder. Static instances share geometry/material and use instanced rendering. Selection callback and typed transforms are explicit.

Critical checks: no floating leaf roots, zero-area faces, inverted outward winding, missing rear faces, abrupt clipped tips, or identical silhouettes between plants. Target fewer than 2500 triangles per plant, matte vertex-colored foliage, named parts, deterministic construction. Validate TypeScript/build and save/read browser screenshots with reference comparison and orbit views.

Suitability: conditional pass for low-poly reconstruction. Two separate clearly bounded targets are present on one sheet; crop them for individual comparison. Occluded geometry and world dimensions are inferred.
