---
name: low-poly-models
description: Generate high-quality low-poly 3D model reference images for any subject, or implement referenced models in Three.js and add their corresponding variants to the sandbox.
---

# Low-Poly Models

## Image creation

Use the image-generation skill/tool. Inspect [the plants reference](assets/08-crops.png) and [the rooster reference](assets/08-rooster.png) as the visual quality target, regardless of the requested subject.

Match their polished 3D render quality: intentional triangular facets, convincing volume, clear silhouettes, carefully shaped details, rich cohesive colors, directional highlights and soft contact shadows. Preserve the low-poly geometry; avoid both crude primitive approximations and photorealistic surface detail.

Default to a clean white studio setting with the complete model in frame and a readable three-quarter view, as in the references. For requested scenes, carry the same modeling, material and lighting quality into the setting. Follow the user's requested composition and context. Reference subjects and labels are not requirements for new images.

## Implementation

Create the referenced models in Three.js and apply them in the project's sandbox with their corresponding variants. Preserve the low-poly appearance, defining shapes, proportions, colors and details of the supplied images.

Follow the existing project structure and sandbox conventions. Use applicable project skills for integration and `img2threejs` for image reconstruction when available. Compare the implemented render with the reference and verify that each corresponding variant can be selected in the sandbox.

Image-only requests require only images; implementation requests require actual Three.js models and sandbox integration.
