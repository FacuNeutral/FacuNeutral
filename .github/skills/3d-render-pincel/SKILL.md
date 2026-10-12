---
name: 3d-render-pincel
description: Generate or restyle hand-painted 3D prototype illustrations and directly create painted texture maps when requested or referenced, including base-color UV atlases and tileable material textures. Use included bust, texture, and animal references. Not for building meshes, Three.js scenes, or vector assets.
---

# 3D render pincel

Create prototype render images and texture maps with controlled flowing strokes, readable painted planes, and coherent color masses.

## Choose the output mode

- **Prototype render:** use for illustrations, character or object previews, and isometric renders. Apply the render composition and visual checks below.
- **Texture map:** use when the user specifies a texture map, base color, albedo, UV atlas, texture sheet, seamless/tileable texture, or asks to create an image like a referenced map. Produce the map itself as the final image. Follow the texture-map workflow below; camera, studio background, floor, contact shadow, and whole-subject framing defaults do not apply.
- An atlas supplied only to guide the brushwork of a requested render remains a style reference. Merely attaching an atlas does not override an explicit render request. When "make one like this" refers to an atlas, use texture-map mode.

Use the requested map type. If unspecified, default to a painted base-color map. Do not add a rendered preview or a collection of PBR maps unless requested.

## Reference roles

- [Painter bust](assets/style-reference-painter-bust.png): primary reference for the finished sculptural rendering, expressive painted facial planes, flowing hair ribbons, and material separation. Ignore the pirate identity, accessories, dark backdrop, and screenshot UI unless requested.
- [Painter base-color atlas, 4K](assets/style-reference-painter-basecolor-4k.jpg): companion reference for opaque pigment layering, directional stroke shapes, local hue variation, and painted value transitions within each material. This is an unwrapped UV atlas, not a composition reference or a seamless texture. In prototype-render mode, its disconnected islands, seams, rotations, and scattered facial fragments must never become a collage or patchwork on the generated subject. In texture-map mode, use it to understand atlas presentation and painted surface treatment; use the target UV layout for actual placement.
- [Painted sculpture](assets/style-reference-painted-sculpt.png): additional reference for flowing brushwork, smooth underlying forms, painted lighting, and edge control. Inspect the face and hair surface treatment; ignore the depicted character, clothing, dark backdrop, UI overlays, and topology counts.
- [Refined hen](assets/style-reference-hen-refined.png): animal example for ivory plumage, grouped feather strokes, warm/cool shading, and full-body isometric presentation.
- [Duck](assets/style-reference-duck.png): companion example for stronger colored brushwork, rounded proportions, and studio framing.

Inspect the painter bust together with its base-color atlas when establishing this style: judge assembled volumes in the bust and pigment treatment inside individual atlas islands. For prototype renders, use the bust as the main generator reference; include the atlas only when it helps surface fidelity, explicitly labeling it as texture-technique evidence. For texture maps, use the atlas as the main surface reference and the bust only to understand assembled material appearance. Only a target-specific UV template or existing target texture defines the UV layout to preserve. Choose additional references relevant to the request instead of automatically attaching every asset. For animal refinements, use the current animal as the edit target and the painted sculpture as a surface-style reference. Species, palettes, anatomy, and framing in these examples are not universal constraints. User-provided references take precedence for identity and composition.

The atlas is stored at 4096 x 4096 pixels, reduced from the supplied 8192 x 8192 original. The bust screenshot stays at its native resolution; do not upscale small references to 4K. Keep reference assets at no more than 4096 pixels on the longest side, preserving aspect ratio.

## Prototype render style direction

- Build a hand-painted game-art finish: opaque, overlapping strokes with visible changes in hue and value, broad planar highlights, and selective broken paint edges. Let color describe the form rather than relying on a texture overlay or heavy physical impasto relief.
- Distinguish material treatment: skin uses broad warm peach/ochre planes and restrained rosy accents; hair uses long grouped ribbons with dark recesses and selective lighter strokes; leather uses broad earth-toned strokes and worn edge accents; bone uses warm ivory planes and deeper crevices. These are technique examples from the bust, not mandatory materials or colors for other subjects.
- Preserve convincing sculptural volume and readable silhouettes. Broad, rounded masses should remain coherent beneath the paint.
- Organize brushwork into three scales: broad calm color masses, medium flowing directional strokes, and sparse fine bristle accents at focal details. Vary length, width, pressure, and density; leave quieter areas so the subject does not become an evenly textured mosaic.
- Paint over a smooth, coherent underlying sculpt. Visible pigment edges are not triangular mesh faces. Comb, wattles, beaks, feet, and other exposed surfaces need the same deliberate painting as the main body; do not leave them as low-poly chunks.
- Use longer curved strokes to describe rounded forms and group feathers or hair into flowing masses. Reserve individual strand or feather detail for selected accents rather than tracing every element.
- Wrap strokes around anatomical or object volumes. Follow feather groups, fur masses, hair flow, folds, or surface curvature as appropriate; do not apply uniform texture noise.
- Establish a readable hierarchy of illuminated, middle, and shadow masses before adding stroke detail. Build lighting with painted color decisions: warm light strokes, cooler shadow strokes, and deliberate local hue variation. Keep the requested palette and recognizable markings.
- On white subjects, use luminous ivory lights, restrained honey-cream transitions, and muted lavender-gray or cool taupe shadows. Preserve the reading of white instead of turning the whole subject beige; deepen soft occlusion at overlaps.
- Control edges: sharper focal features and selected overlaps, softer transitions across broad volumes. Avoid equally sharp feather cutouts or uniform outlines everywhere.
- Prefer matte painted surfaces, with selective gloss for eyes or materials that benefit from it. Avoid a uniformly glossy plastic appearance.
- Use soft studio light, gentle ambient occlusion, and a grounded contact shadow. The default background is warm off-white with a subtly painted floor.
- Avoid photorealistic microdetail, flat 2D shading, dominant black outlines, random triangular mosaics, excessive low-poly facets, and brush texture that hides the subject.

## Prototype render composition defaults

Unless the user specifies another view, use an orthographic isometric three-quarter view: approximately 45 degrees around the subject from the front and 30-35 degrees of camera elevation above the ground. Make the front, one side, and upper surfaces readable. Keep the subject upright; do not simulate a new camera angle by turning only its head.

For edits requesting the same framing, lock aspect ratio, subject scale, margins, facing direction, camera elevation, and floor placement before refining the paint.

Show the whole subject with comfortable margins, including feet, tail, or relevant extremities. Center a single subject on the default studio background. Let the requested subject determine aspect ratio and facing direction. User choices for pose, framing, scenery, palette, and transparency override these defaults.

## Generate or edit

Select the output mode first. Use this workflow for prototype renders; use the texture-map workflow for maps.

1. Identify the subject and whether the request is a new illustration or an edit. For edits, state the identity, proportions, markings, pose, and other features that must remain unchanged; modify only the requested attributes.
2. Inspect the bundled style image and any local user references with the image-viewing tool. Label every input as an edit target, subject reference, or style reference. Bundled examples are style references unless the user requests those exact subjects. Distinguish painting technique from subject identity, camera, and background.
3. Use the available built-in image-generation tool to produce the raster image. Follow the imagegen skill when available for tool execution and asset handling. For new subjects, include the style reference as an input and explicitly request style transfer without copying the reference subject's anatomy, colors, or incidental UI.
4. For local image inputs, use the tool's reference-path mechanism when supported. Otherwise use visible conversation images according to the tool's documented rules. Do not invent arguments or silently substitute a different generation backend if the tool is unavailable.
5. Inspect the result against the checks below. If a material mismatch remains, make a targeted correction that preserves the successful elements. Avoid unsolicited batches or endless variation.
6. Display the final image. If it is intended for the project, copy the selected output to an appropriate project asset path; do not leave a consuming project reference pointing into a temporary location. For transparency requests, use actual alpha rather than a painted checkerboard.

This skill creates images, not actual 3D models. Do not create meshes, modify the canvas, or run model-lab testing unless the user separately requests model implementation.

## Prototype render prompt scaffold

Adapt the following to the request; omit irrelevant constraints and replace bracketed fields before calling the generator.

```text
Primary request: [subject and requested action].
Inputs: [identify edit target, subject reference, surface-style reference, and framing reference].
Preserve: [identity and invariants for an edit; omit for new subjects].
Style: a premium hand-painted 3D sculpture with rounded, convincing volume;
coherent underlying forms with broad painted highlight planes, opaque
overlapping pigment, local hue variation, large calm tonal masses, medium flowing curved
brush strokes wrapping around the volumes, and sparse fine bristle accents;
layered opaque pigment, deliberately painted warm highlights and cool shadow
masses, soft broad transitions and selected sharp focal edges;
matte surfaces with selective material gloss. Avoid evenly scattered flecks
and low-poly chunks on exposed body parts.
Transfer the brushwork and sculptural rendering of the style reference,
while retaining the requested subject's own anatomy, palette, and markings.
If a base-color atlas is supplied, transfer only the painting technique
inside its islands; never reproduce the UV layout, seams, or body fragments.
Camera: orthographic isometric three-quarter view, 45-degree azimuth from
front and approximately 30-35-degree elevation; front, side, and upper
surfaces visible. [Replace if the user requests another view.]
Composition: entire subject visible with comfortable margins, softly lit
warm off-white studio background, painted floor and soft contact shadow.
Avoid: photorealistic microdetail, flat 2D appearance, noisy tiny triangular
facets, uniform plastic gloss, text, UI overlays, borders, and watermarks.
```

For stronger painting, improve stroke grouping, length variation, edge control, and tonal structure while retaining rounded volume; simply adding more texture usually worsens the result. For camera edits, rotate the whole subject consistently and expose the appropriate upper surfaces rather than merely shifting the eyes or bill.

## Prototype render visual checks

- Does the requested subject retain its identity and essential features?
- Is the brushwork visibly painted, with broad masses, flowing medium strokes, and restrained detail rather than uniform angular flecks?
- Are exposed parts coherently sculpted and painted, and are light-colored subjects still readable as their intended color?
- If framing was locked, are scale, margins, camera, and placement preserved?
- Do stroke directions and light/shadow patches reinforce the 3D volume?
- Does the finish show deliberate opaque color planes and material-specific strokes, rather than generic smooth plastic with added noise?
- Has the atlas influenced pigment treatment without introducing disconnected patches, seams, or copied facial fragments?
- Does an isometric request show an elevated three-quarter view rather than a frontal or eye-level view?
- Are extremities intact, framing complete, and shadows grounded?
- Are requested background, palette, and transparency respected?


## Texture-map workflow

1. Identify whether the output is a **UV atlas** for a particular model, a **tileable material texture**, or a **concept texture atlas** intended as a visual reference. Inspect supplied maps and templates with the image-viewing tool. Label each input as target layout, existing texture to edit, material/color reference, or brushwork reference.
2. For a model-specific atlas, preserve the supplied UV island boundaries, positions, rotation, scale, aspect ratio, and corresponding anatomical/material regions. Paint within that layout, continue related colors across matching seams, and retain or provide edge padding appropriate to the requested use. Do not repack islands, scatter face details randomly, or leave UV wireframe lines in the finished map. If only a rendered model image is supplied, ask for its UV template or existing texture before claiming model compatibility.
3. If the user requests an atlas like the bundled example without supplying target UVs, create a concept atlas directly: organize painted regions for the requested subject/materials and explain that it requires matching UVs before application. The bundled atlas provides style and presentation evidence, not UV coordinates for unrelated models.
4. For a tileable material, fill the canvas with the requested painted surface at consistent scale. Continue color and stroke flow across opposite edges; avoid isolated hero objects, directional light gradients, borders, and strong landmarks that expose repetition.
5. For base color/albedo, show surface color and painted pigment directly. Avoid cast shadows, contact shadows, environment reflections, shiny highlights, perspective, or simulated raised paint. Stylized painted value variation is welcome; add deliberately baked lighting or occlusion only when requested. Keep other map types tied to their stated channel semantics rather than applying the colorful base-color treatment to them.
6. Generate or edit with the built-in image-generation tool, following the imagegen skill and its documented reference inputs. State the map type and layout constraints explicitly. Aim for broad color areas, directional medium strokes, and restrained bristle accents inside each material region.
7. Inspect the map itself. Check UV placement against the target template when available, seam color continuity and padding for atlases, and opposite-edge continuity for tileable textures. Do not claim exact UV alignment or seamlessness based on the prompt alone; report any remaining mismatch.
8. Deliver and display the map as the final image, saving project outputs to an appropriate asset path. Default to a square image for new maps and preserve dimensions/aspect ratio for existing target layouts. Use up to 4096 pixels on the longest side unless the user specifies otherwise; verify actual output dimensions and report them rather than labeling a smaller image "4K". Prefer PNG for clean texture exports and preserve requested alpha.

## Texture-map prompt scaffold

Choose either the atlas or tileable layout clause and omit the other.

```text
Primary request: create the texture map itself for [subject/material].
Map type: [painted base color/albedo, or specifically requested channel].
Inputs: [target UV template/existing texture, material reference, style reference].
Output: a flat, edge-to-edge raster texture image, [dimensions/aspect ratio].
Painting: opaque overlapping pigment, broad calm color regions, medium
directional brush strokes, local hue/value variation, sparse bristle accents.
Adapt the brushwork to each material and keep the requested palette.
Atlas layout: [preserve the supplied target UV layout exactly, including
island placement, orientation, scale, region correspondence, seam colors,
and edge padding; OR create a concept atlas with no claimed model fit].
Tileable layout: [continuous material surface with consistent stroke scale
and matching opposite edges, suitable for repetition in both directions].
Base-color treatment: surface pigment with controlled painted tonal
variation; no cast shadows, studio lighting, reflections, or specular glare.
Deliver only the map image. Exclude a posed character, 3D preview sphere,
scene, camera view, floor, frame, labels, UV wireframe, UI, and watermark.
```

## Texture-map visual checks

- Is the deliverable the requested flat map, with the intended map type and actual dimensions?
- For a target atlas, do regions stay aligned with the supplied UVs, with appropriate padding and consistent seam colors?
- For a concept atlas, is its need for matching UVs clear?
- For tileable textures, do opposite edges connect without obvious color or stroke breaks?
- Does the paint follow material regions with controlled stroke scale rather than random fragments?
- Are scene lighting, preview objects, UI, labels, and wireframe guides absent from the final map?
