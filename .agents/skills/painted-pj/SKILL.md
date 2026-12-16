---
name: painted-pj
description: Create or restyle hand-painted 3D dialogue portraits and precise image animation loops for multiple characters, including static idle breeze and blinking. Produces transparent raster assets, not 3D models.
---

# Painted PJ

Design a character in the bundled reference's hand-painted 3D style and three-quarter bust pose. By default, deliver a transparent portrait with a curved lower silhouette suitable for a circular dialogue profile. Optional animals and atmospheric accents may accompany the character when requested.

## Reference examples

Inspect these local images with the image-viewing tool before generating:

- [Approved farmer portrait](assets/reference-farmer.png): primary example for the finished style, pose, framing, expressive eyes, sculptural volume and curved lower silhouette. It defines presentation, not a mandatory gender, outfit, skin tone or hairstyle for new characters.
- [Painted facial planes](assets/reference-painted-planes.png): secondary example for broad opaque pigment, warm/cool value grouping and flowing hair strokes. Transfer only painting technique; ignore its pirate identity, teal hair, accessories, backdrop and screenshot UI.
- [Complete headband knot](assets/reference-headband-knot.png): detail example when a tied headband is relevant. Both free cloth ends must emerge coherently from the knot; the upper-left tip remains distinct from the continuous band.

For example requests and prompt adaptations, read [references/examples.md](references/examples.md).

## Portrait animation loops

For animated portraits, read [resources/portrait-animation.md](resources/portrait-animation.md) before generating. It defines the reusable **static animation** (barely perceptible idle breeze and breathing) and **blink** modes, the frame-count contract, and the farmer example resources. Honor requested frame counts, including ten-frame idle revisions. Preserve the target character's identity rather than inheriting the farmer's appearance. Add useful new user-provided examples to these resources as work continues, distinguishing references from reviewed outputs; do not label generated examples as user-approved without confirmation.

Extract every newly generated sprite-sheet frame at exactly 627 × 627 pixels, preserving the original sheet and using one uniform sheet normalization when necessary. Runtime derivatives remain 300 × 300 pixels.

After every created or modified animation image, test the full-resolution original in the canvas Portrait Animation Editor before accepting it or generating its compressed runtime derivative. Follow the mandatory image-review workflow in [resources/portrait-testing.md](resources/portrait-testing.md). Automated metrics assist visual review; they never certify natural motion.

Lock illumination across every animation frame: exposure, white balance, shadow masses, highlight positions, saturation and painted texture must stay consistent with the exact neutral anchor. Abrupt brightness or color changes during a blink are defects, even when eyelid motion is correct. Compare stationary skin, hair and clothing at native resolution and during repeated avatar-size playback, including the return to the original. Regenerate frames with visible lighting flicker; do not disguise it with crossfades. Keep animated weather in an independent transparent foreground layer so it does not repaint or relight the character between frames.

## Default pose and avatar silhouette

For runtime image compression with preserved originals, use [resources/compress-images.mjs](resources/compress-images.mjs). Read the compression section in [resources/portrait-animation.md](resources/portrait-animation.md) for the 300 × 300 portrait workflow and command.

- Match the approved farmer's upright chest-up portrait at approximately eye level: torso and head in a gentle three-quarter turn toward the viewer's right, eyes meeting the viewer, slight friendly head tilt. Use this reference rather than the elevated isometric camera of general object renders.
- Keep the complete head, hair, headwear and shoulders inside the image with transparent breathing room. Center the face so it remains the focal point at dialogue-avatar size.
- Finish the lower chest and shoulders as one smooth, rounded, downward-convex arc, like the approved portrait. This is the character's cutout boundary, not a black silhouette, pedestal, oval badge or painted circle. Avoid a flat rectangular bottom or ragged torso cutoff.
- Prefer a square canvas. Arrange face and essential accessories within an imagined circular crop; keep optional outer curls or accents expendable. If the UI allows hair to extend above a circle, preserve the complete cutout rather than baking in a circular mask.
- Default to actual alpha transparency, including between curls and around accessories. Do not paint a checkerboard, solid background, circular disk, border, floor or cast shadow.
- Explicit user choices for pose, framing, background or expression override these defaults.

## Artistic direction

Use a smooth, coherent 3D sculpt underneath visible, intentional painting. Establish broad calm light, middle and shadow masses, then medium curved opaque brush strokes that follow volumes, with sparse fine accents. Combine broad painted highlight planes, local hue variation and selective broken pigment edges. Avoid an evenly applied texture filter.

Skin uses warm peach/ochre/ivory highlight relationships adapted to the character's own complexion, restrained terracotta or rosy accents, and cooler taupe or muted lavender shadow relationships. Preserve the intended skin tone. Hair uses flowing grouped ribbons, dark recesses and selective broad lighter strokes rather than individually rendered strands. Fabric uses brush-shaped color masses following folds. Keep material differences readable.

Aim for matte painted skin and clothing with selective gloss in the eyes or metal. Eyes should be expressive, with readable irises, natural dark round pupils and controlled highlights. The farmer's honey-gold eyes are an example, not a required eye color for every character; preserve supplied identities unless recoloring is requested.

Avoid plastic gloss, photorealistic pores, dominant outlines, flat 2D shading, chunky triangular facets, scattered flecks, heavy raised impasto and tiny uniform hatching that substitutes for deliberate painted planes.

## Identity and optional extras

For an edit, identify the target separately from style references. Preserve recognizable facial structure, proportions, age, complexion, expression, gaze, hair and clothing unless the user requests changes. List requested changes explicitly. Do not transplant the style reference's face or costume.

For a new character, choose identity and costume from the user's brief while retaining the presentation and painting language. Do not automatically reuse the farmer's orange headband, overalls, freckles, bun or golden eyes.

Animals may be held, perched or positioned beside a shoulder when requested. Paint them with the same volume and stroke hierarchy, retain their anatomy, and keep the main face unobstructed. Adjust the bust composition so the companion's identifying features survive the circular profile crop.

Atmospheric extras can include a few drifting leaves, fireflies, snowflakes, rain droplets or a restrained magical glow. Use only requested or clearly implied effects. Keep accents sparse, locally transparent and secondary to the face; preserve empty alpha around the composition. Avoid turning an effect into an opaque environmental backdrop. Never add companions or effects merely because this skill supports them.

## Generation and review

1. Read the available imagegen skill for tool execution and asset handling. Inspect the target and relevant bundled references, labeling each as identity/edit target, pose reference, detail reference or painting reference.
2. Use the built-in image-generation tool by default. Pass local reference paths when supported; set transparent background explicitly for the default output. For animation, prefer one registered sprite sheet containing all requested motion and blink frames, then extract uniform cells and export 300 × 300 runtime frames using the workflow in `resources/portrait-animation.md`. A sheet is one animation asset, not a sheet of unrelated design options. Use separate generation when requested or when a sheet cannot retain identity, registration or legible detail. When the user explicitly authorizes localized deterministic deformation, follow the alternative in that resource.
3. Review the generated image for identity, pose, painted planes, complete accessories, legible eyes and a smooth curved lower boundary. Check the imagined circular crop and thumbnail readability, especially with companions. Correct a concrete mismatch while preserving successful elements.
4. Verify actual dimensions and alpha with image metadata or pixel inspection when available. Visual black around the preview alone does not establish transparency. Preserve generated alpha.
5. Display the result and save project deliverables with descriptive versioned names in the appropriate image asset directory. Keep reference images bundled with this skill; never leave skill references pointing into OS temporary folders. Do not overwrite or activate an existing application asset unless requested.

This workflow makes raster portraits. Model implementation, canvas code changes and Model Test Lab work require a separate request.

## Prompt scaffold

```text
Create/edit one hand-painted 3D dialogue portrait of [character].
Inputs: [identity/edit target], [approved farmer as pose/framing/style reference],
[optional pigment/detail references with their limited roles].
Preserve for edits: [facial identity, proportions, expression and other invariants].
Requested changes: [specific changes only].
Pose: match the approved farmer's eye-level three-quarter chest-up portrait,
gentle turn toward viewer's right, gaze to viewer, slight friendly head tilt.
Composition: complete head and shoulders, face centered for an imagined
circular dialogue profile; smooth rounded downward-convex lower bust edge.
Style: rounded coherent sculptural volume, broad opaque painted light and
shadow planes, medium flowing curved pigment strokes, selective broken edges,
calm color masses, material-specific brushwork, matte finish and selective eye gloss.
Identity/palette: [brief-specific traits; do not copy the reference character].
Optional extras: [requested companion/effects and placement, or omit].
Background: genuine alpha transparency including all cutout gaps; no circle,
badge, backdrop, floor, text, UI, watermark, plastic gloss or triangular mosaics.
```
