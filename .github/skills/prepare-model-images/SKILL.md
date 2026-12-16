---
name: prepare-model-images
description: Prepare and save complete render, mesh and applicable animation skeleton reference images for translating a requested subject into a 3D model. Use only when the user requests this preparation; ordinary image generation or model implementation does not trigger it.
---

# Prepare Model Images

Create a reusable visual reference package for any requested model. Preserve the supplied design, proportions, materials, colors and low-poly facets. Generate images only when the user requests preparation; do not run automatically after other image or model tasks. This workflow produces reference images, not an implemented mesh.

## Destination and inputs

Save requested packages under the repository's `model-preparation/<subject>/<version>/`. Create subject directories only for requested preparations. Use descriptive English subject slugs and a new version directory when outputs already exist; do not replace earlier packages implicitly. Copy final generated files from the image tool's returned paths into this folder.

Use supplied subject images as identity references and any supplied mesh screenshot as a presentation reference. Inspect local references before use. Keep one canonical subject reference for every view. Different characters or variants receive separate packages. Use the imagegen skill/tool for raster generation.

## Default package

Produce a separate complete image for each entry unless the user asks for a sheet:

| Filename | Content and camera |
| --- | --- |
| render-front.png | Colored full model, true orthographic front |
| render-side.png | Colored full model, true orthographic right profile |
| render-back.png | Colored full model, true orthographic rear |
| mesh-top.png | Neutral gray model with thin dark triangulated mesh lines, orthographic top |
| mesh-front.png | Neutral gray model with the same mesh lines, orthographic front |
| mesh-side.png | Neutral gray model with the same mesh lines, orthographic right profile |
| mesh-iso.png | Neutral gray model with the same mesh lines, elevated isometric three-quarter |
| render-iso-wireframe.png | Original colored render with thin mesh lines superimposed, matching the mesh isometric camera |

The front is the subject's anatomical forward direction. For objects, identify the functional front from the reference. Keep the pose fixed, feet/base grounded, wings/attachments unchanged, and cameras centered on the same model. Human and humanoid subjects must use a T-pose in every render, mesh and skeleton view: upright torso, arms extended horizontally at shoulder height, neutral hands, straight legs and feet grounded. Animals use an appropriate neutral rest pose; do not impose a human T-pose on them. Top view looks vertically downward, with the front toward the top of the image. Use consistent scale within orthographic views where practical, equal margins and at least 10% framing clearance. Never crop extremities, tails, feet, appendages or structural parts.

Use a white studio background and soft contact shadows for colored renders. For mesh views, follow the supplied example: medium gray background, light gray solid faces, thin dark visible triangle edges, no selection colors, grids, viewport controls, labels or hidden-edge clutter. The overlay retains original material colors and shows visible mesh edges across all components, including bill, feet and eyes.

## Conditional animation skeleton package

For characters or subjects with meaningful articulated animation, add three separate full-model images:

| Filename | Content and camera |
| --- | --- |
| skeleton-front.png | Complete wireframe model with animation skeleton, orthographic front |
| skeleton-side.png | Same model and skeleton, orthographic right profile |
| skeleton-iso.png | Same model and skeleton, elevated isometric front three-quarter |

Omit skeleton images for walls, stones and other inert, immobile or non-articulated props. Rigid translation or rotation alone does not justify an internal skeleton. An explicitly animated articulated prop can receive a skeleton when its joints serve the requested motion.

Match the supplied skeleton screenshots as presentation references: dark charcoal background, subdued blue-gray transparent wireframe silhouette, clearly visible thin yellow bone connections and small orange joint markers. Show the entire character and all required joints without cropping, UI controls or unrelated scene objects. This transparent skeleton mode may show hidden mesh edges so the internal structure remains visible; it differs from the solid mesh views above.

Use one consistent proposed rig hierarchy, joint positions and rest pose across the three images. Place meaningful connected chains inside the anatomy: root/pelvis, body/spine, neck/head, paired limb joints, wing or arm chains, and tail where applicable. Distinguish optional controls or hierarchy links from deforming bones. Do not treat every long line from the root in a screenshot as a mandatory anatomical bone. Humanoid rigs remain in T-pose, aligned with the matching render and mesh views. Animal rigs match their neutral rest pose and actual proportions.

Generated skeleton images are conceptual rigging references, not verified bone transforms, skin weights, a bound armature or a usable animation rig. If an actual rigged mesh is available and exports are authorized, render these views from that shared model instead of implying generated images establish exact rig data.
## Terminology and accuracy

A wireframe camera view is not an unwrapped UV atlas. When the user calls a mesh screenshot a UV map, explain briefly that these deliverables are mesh references. Do not claim generated images contain an exact shared topology, real UV coordinates, or a usable 3D file. If actual UV data is requested, it must come from an existing or separately authorized implemented mesh and its unwrap; do not invent an atlas and call it valid UV data.

## Generation and review

Generate one asset per tool call with explicit camera, material mode, complete framing and design invariants. Reuse the canonical reference across all calls. Request true front, profile, rear and top views rather than a generic three-quarter render. Inspect each output for camera correctness, full silhouette, design drift and readable continuous mesh edges. Correct material or camera failures with a targeted regeneration. Generated camera views may differ in topology; record that limitation instead of presenting them as exact technical projections.

Save the requested images without generating a manifest.json file. Mention material deviations or missing deliverables briefly in the completion message. Finish with saved package links and a concise completion summary. Creating Three.js models, changing sandbox code or adding unrelated variants requires a separate implementation request.
