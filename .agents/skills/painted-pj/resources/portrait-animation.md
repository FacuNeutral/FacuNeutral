# Portrait animation resources

Use this workflow for any character, with the supplied portrait as the identity and registration source. The farmer is an implementation example, not a character template.

## Current farmer revision (2026-10-30)

The user rejected the ten-frame deterministic v3 idle because its motion was effectively invisible and explicitly chose AI regeneration for five new frames with minimal but visible body and hair movement. This latest request supersedes the earlier ten-frame count and fixed-body farmer guidance below. Do not use localized deterministic deformation for this revision.

The active idle uses `idle-v4-01.png` through `idle-v4-05.png` from the farmer runtime folder, reverses through 04 to 01, and returns to the exact neutral at 140 ms per frame. The five full-resolution RGBA originals retain 1254 × 1254 registration and alpha extrema 0–255; runtime derivatives are 300 × 300. Existing zero pauses and the blink/rear cycle remain unchanged. Original editor tests passed, with broad-change and centroid warnings requiring visual interpretation. Incidental painted differences remain; outputs are pending user review, not user-approved.

Project originals and prompt notes: [originals](../../../../canvas/src/assets/images/chat/farmer-v1/originals/) and [v4 prompt set](../../../../canvas/src/assets/images/chat/farmer-v1/idle-v4-prompts.md). Earlier v3 instructions and assets below are historical examples.

## Shared loop contract

- Default to 3 to 6 distinct images per animation unless the user requests another count. The latest gentle-idle revision requests ten moving inbetweens in addition to the exact neutral anchor. Reuse images when reversing motion. Return to the exact original file, never a regenerated approximation of frame zero.
- Preserve canvas dimensions, alpha, camera, face position, pose, gaze, expression, outfit, palette, lighting and brushwork. Change only the animation's named features. Inspect each generated frame and the sequence at actual avatar size for drift or flicker.
- Prefer one sprite-sheet generation for the complete animation, anchored to the original portrait. Read the sheet workflow below. Use separate frame generation when explicitly requested or when a sheet fails continuity/detail review. If the user explicitly authorizes deterministic localized deformation, use the workflow below to preserve stationary pixels exactly.
- Keep frames registered in one coordinate system. Do not independently crop, rescale, recenter or normalize the silhouette of each image. Record dimensions and alpha, and review the return to frame zero.
- Save versioned character-specific resources and timing metadata. Keep neutral, static and blink files reusable independently; never hardcode anatomy or eye coordinates into the player.

## Single-image sprite-sheet workflow

For all new sprite sheets, extract each original frame at exactly 627 × 627 pixels. Request a matching square-cell grid; if its aspect ratio is correct but its cell size differs, normalize the entire sheet uniformly with `--size 627` before slicing. Preserve the untouched generated sheet and do not resize or recenter individual frames. Existing originals remain unchanged; runtime derivatives remain 300 × 300.

Prefer one transparent sheet with a uniform grid containing the complete motion and blink set. For four wind poses and their moving blink variants, request four columns and two rows: open eyes on top, matching half/closed/closed/opening lids below. Request 2508 × 1254 for eight 627 × 627 cells. Lock local framing, padding, scale, pose, lighting and attachment points across cells. No gutters, labels, grid lines or baked weather. When correcting hair, retain successful clothing motion; keep face-side curls compact with tiny tip movement instead of sideways extension or swinging roots.

Preserve the unchanged generated sheet in the character's `sheets/` folder. Inspect actual dimensions and alpha. Slice square cells with [extract-sheet.mjs](extract-sheet.mjs), which rejects nonsquare grid proportions. Use `--size 627` to uniformly normalize the whole sheet onto the required 627px lattice when necessary; record that normalization and retain the untouched generated source. Never independently crop silhouettes or stretch cells. Correct malformed proportions or clipped arms through generation instead of guessing character bounds. Require transparent padding beyond both elbows inside every cell.

```powershell
node .agents/skills/painted-pj/resources/extract-sheet.mjs --input canvas/src/assets/images/chat/strom-farmer/sheets/wind-v2.png --output canvas/src/assets/images/chat/strom-farmer/originals --columns 4 --rows 2 --names wind-v2-01,wind-v2-02,wind-v2-03,wind-v2-04,blink-v2-01,blink-v2-02,blink-v2-03,blink-v2-04
```

Extract the complete sheet, then test every original before accepting runtime derivatives. Register cells in the editor and review open-eye motion, moving blink, adjacent transitions and loop return at native and avatar size. Only then export uniform 300 × 300 runtime frames with `compress-images.mjs`. Already-300px cells require no upscaling. Keep the prompt, source dimensions, row-major cell map and review findings with the character. One sheet accelerates generation; it does not guarantee consistent paint or registration.

When a whole generated row has a demonstrable shared registration offset, `--row-offsets 0,26` applies a documented common vertical correction in output pixels. Inspect corresponding fixed landmarks first, preserve the unchanged sheet and raw crops, and confirm neither row correction clips the silhouette. Do not use per-frame automatic fitting to conceal camera or anatomy drift. The extractor reports alpha bounds and edge contact for every cell.

## Static animation

This name means an almost-still living portrait. Keep the face anchored with eyes open and the same expression. Add only a tiny breeze in existing loose hair and flexible accessories, plus almost imperceptible shoulder/chest breathing. For other characters, move only relevant existing features; do not invent hair or a headband. No camera bob, speaking, broad gestures or head turn.

Use direct, fully visible frame changes. Add painted intermediate frames to soften movement instead of crossfading or interpolating opacity. The latest farmer revision replaces the rejected four-frame idle with ten progressive inbetweens, sampled with sine easing from neutral toward a small peak excursion and reversed back through the same images to the exact neutral. Use a general duration of 65 ms, with optional individual frame overrides. Reverse through the same images rather than jumping from the maximum displacement to neutral. Hold the exact original portrait for 2500 ms between gestures. Run three idle gestures, then one blink, and repeat; every gesture must be separated by a static base pause. Preserve background alpha while keeping each displayed character frame at full opacity. Judge motion at the final display size: it should be barely visible. Requested pixel displacements are prompt targets, not guaranteed output measurements. Review generated movement and registration before claiming exact continuity.

The user rejected the first farmer static frames as unnatural. They were removed from both runtime and skill resources. For the revision, keep the face and body still and restrict the edit to the loose hair and cloth tips, with four progressive positions in the same direction. Do not combine unrelated right/left poses into a fast gesture. Prioritize stable facial features and painted texture over adding body movement. This lesson applies to every character: choose a small set of flexible features, preserve their attachment points, and avoid repainting stationary regions.

## Intermittent and continuous playback

Current farmer preference: all clips for **Guía de la granja** have `pauseMs: 0`. Play its authored cycle continuously without inserted base holds. Preserve neutral return frames at normal frame speed. This character-specific setting supersedes the earlier 2500 ms farmer examples below; other characters may still use pauses.

Keep frame speed separate from scheduling. Each clip has `frames`, optional `repeat` (default 1), and optional `pauseMs` (default 0). The pause displays the exact base before every occurrence, including repeated occurrences and the beginning of each full cycle. The next occurrence's pause therefore also provides the rest after the previous animation. Do not bake long idle holds into individual moving frames.

In the authored JSON, clip `durationMs` is the general frame duration (default 65). A frame without `durationMs` inherits it; a frame with `durationMs` overrides only that frame. The editor offers individual toggles and a reset to general timing for all frames. Preview the complete authored sequence with its pauses/repeats as well as the isolated clip. Test recordings must cover the calculated full-cycle duration rather than a fixed number of seconds.

Use `repeat: 3, pauseMs: 2500` when repeating one idle clip. With multiple idle variants, keep three idle occurrences before the blink: the farmer now plays gentle idle → rear-hair breeze → gentle idle → blink, each with `pauseMs: 2500`. Omit `pauseMs` or set it to zero for continuous movement; the player must not force base holds on continuous clips. End intermittent gestures at the neutral pose so the following pause is seamless. Continuous loops may keep moving across frame and cycle boundaries.

### Rear-hair breeze variant

For an additional idle animation, select a different existing flexible region rather than amplifying the entire character. The farmer example targets the hanging rear curls behind the ears and beside the neck. Keep the face, front hair, bun, headband, body and attachment points fixed. Prompt four progressive positions in the same direction, then reverse the same frames to neutral. Requested tip displacements are 2, 4, 6 and 8 pixels to the viewer's right on the 1254-pixel source, slightly stronger than the gentle idle. These are prompt targets, not guaranteed measured displacements. Use the same 65–85 ms cadence and full-opacity frame swaps. Adapt the moving region to each character's actual anatomy and costume; do not add rear curls to characters without them.

Generated rear-breeze frames, pending user review: [01](farmer-v1/rear-breeze-01.png), [02](farmer-v1/rear-breeze-02.png), [03](farmer-v1/rear-breeze-03.png), [04](farmer-v1/rear-breeze-04.png). The built-in image tool uses the exact neutral portrait as the sole identity/registration anchor for each frame, requesting only the named curl movement and locking the remaining painted features. Runtime PNGs share the same filenames in the farmer runtime folder. Keep this variant independent from the gentle idle and blink resources.

Visual review placed the 4-pixel-target output before the 2-pixel-target output because its observed curl excursion was smaller; the 6- and 8-pixel-target outputs follow. Order generated images by the resulting motion rather than assuming prompts enforce exact displacement. Some incidental painted differences remain possible.

## Authorized deterministic idle generation

The user explicitly chose localized deformation of the original for the ten-frame farmer idle to prioritize continuity. [generate-portrait-idle.py](generate-portrait-idle.py) uses compact smooth displacement kernels, sine-spaced inbetweens and premultiplied-alpha bilinear sampling. Pixels outside motion kernels and inside protected polygons are copied exactly. This is a raster deformation, not ten independently repainted images. No opacity crossfade is used. Dependencies: Python, Pillow, NumPy and the canvas testing runtime.

Coordinates belong to each character's configuration; never reuse the farmer's protected face polygon or hair controls for another identity. Inspect the character and configure existing flexible regions and stationary areas. The [farmer configuration](farmer-v1/idle-deformation.json) limits peak curl displacement to 2.4 source pixels, bandana tips to 1.4 pixels and chest breathing to 0.15 pixels; summed kernels can differ where they overlap. The generator tests every saved full-resolution PNG before rendering the next image and stops on technical failure. Naturalness still needs sequence review.

From the repository root:

```powershell
python .agents/skills/painted-pj/resources/generate-portrait-idle.py --config .agents/skills/painted-pj/resources/farmer-v1/idle-deformation.json --source canvas/src/assets/images/chat/farmer-photo.png --output canvas/src/assets/images/chat/farmer-v1/originals --count 10 --test-project canvas
```

The active idle uses `idle-v3-01.png` through `idle-v3-10.png`, then reverses through 09 to 01 and returns to exact neutral. Older `idle-v2` files are historical rejected examples and are excluded from the active character inventory.

## Blink

Use three images: original open eyes, halfway closed upper eyelids, fully closed eyelids. Play original → half → closed → half → exact original. Keep brows, mouth, head, hair and shoulders fixed. Preserve eye geometry and natural eyelash arcs; do not squash the whole face or paste generic lids.

Use discrete frames rather than long crossfades that ghost the irises. Suggested timings: half 65 ms, closed 85 ms, half 65 ms. Leave several seconds of open eyes between blinks. A full-image blink should begin and end at the neutral static frame; do not abruptly replace a moving breeze frame with a differently aligned head.

## Farmer v1 example

Generated example; the revised idle frames remain pending user review for naturalness and continuity.

- [Neutral / exact loop anchor](farmer-v1/neutral.png): supplied target, including the closed-mouth smile.
- Current static frames: `farmer-v1/idle-v3-01.png` through `farmer-v1/idle-v3-10.png`. Ten deterministic localized-deformation inbetweens replace the rejected v2 animation; the originals and reduced derivatives share their registration. The v2 images are historical rejected resources, not active idle frames.
- [Half blink](farmer-v1/blink-half.png) and [closed blink](farmer-v1/blink-closed.png).
- The active inventory contains neutral, ten gentle idle frames, four rear-breeze frames and two blink frames at 1254 × 1254 RGBA with alpha range 0–255. They are examples for inspection, not identity references for unrelated characters.
- Runtime resources: `canvas/src/assets/images/chat/farmer-v1/` contains compressed 300 × 300 PNGs, including `neutral.png` as the runtime anchor. Full-resolution images are retained separately in its `originals/` subfolder. The supplied anchor also remains at `canvas/src/assets/images/chat/farmer-photo.png`. Skill example PNGs above remain full-resolution source references.
- Player: `canvas/src/components/AnimatedPortrait.tsx`; schedule builder: `canvas/src/components/portraitTimeline.ts`; resource timing: `farmer-v1/resource.ts` in the runtime folder. Clips contain `{ src, durationMs }` frames and optional `repeat` / `pauseMs`; the player uses discrete visibility changes with no opacity interpolation, expands the schedule, predecodes images, loops to the first scheduled frame, and falls back to neutral on load failure or reduced motion. Hidden tabs and paused portraits stop playback.

## Runtime compression

Use [compress-images.mjs](compress-images.mjs), extracted and adapted from `discord-reset/tools/meshy-converter/src/textures/canvas-engine.ts` and `batch.ts` on 2026-10-30. It preserves the source tool's local Chromium pipeline: decode → Canvas 2D high-quality smoothing → drawImage → PNG toBlob. The adapter adds a noninteractive square-portrait batch command, separate source/output folders, collision checks and size reporting. No AI generation or repainting occurs during compression.

Keep original PNGs in a separate `originals/` folder before replacing runtime derivatives. Always resize every frame and the neutral anchor from the full-resolution sources with the same settings. Do not crop or recenter independently, and do not compress an already compressed output. Preserve source references in this skill. PNG retains alpha; its quality setting is not adjustable. File-size savings come chiefly from reduced resolution. The script rejects nonsquare sources to prevent distortion; prepare one shared square registration for a nonsquare character first.

From the repository root, with Playwright and Chromium already available through `canvas/`:

```powershell
node .agents/skills/painted-pj/resources/compress-images.mjs --input canvas/src/assets/images/chat/farmer-v1/originals --output canvas/src/assets/images/chat/farmer-v1 --size 300 --modules-from canvas/package.json --overwrite
```

`--overwrite` replaces output derivatives only; the input folder must differ from the output folder. Without it, existing output files stop processing. `--modules-from` identifies the package.json whose installed Playwright dependency is used, so the saved script does not depend on the external discord-reset project. For another character, supply its own source and output folders. The farmer batch contains 11 images, reduced from 16,184,098 to 1,363,918 bytes (91.57% smaller), each 300 × 300 with alpha. Reuse the compressed neutral file at every runtime return to base.

Verified source backups match the full-resolution skill examples byte for byte. This Chromium export produced alpha extrema 0–254; transparent pixels remain transparent and the character remains effectively opaque. Do not require a maximum alpha of exactly 255 when validating this engine's derivatives.

## Reusable generation prompt

```text
Edit target: [original portrait], sole identity and registration source.
Create ONE [static / half-blink / closed-blink] animation frame.
Preserve exact dimensions, framing, scale, pose, facial geometry, expression,
gaze, costume, colors, lighting, painted strokes and rounded alpha cutout.
Change ONLY: [small named feature displacement or eyelid closure].
Keep all other features aligned with the original and preceding frame.
Genuine alpha transparency; no backdrop, sheet, text or redesign.
The sequence must return to the exact original portrait.
```

The revised static prompt set used the original as the sole identity and registration anchor for every image, requesting hair/headband tip shifts of approximately 0.8, 1.6, 2.4 and 3.2 pixels to the viewer's right, tapering to zero at their roots. It explicitly locked facial features, expression, head, body, clothing and brushwork, with no repainting, overall transform or texture variation. These are requested amplitudes; generated images can still contain incidental changes and should not be described as pixel-identical outside the edit. Blink prompts specified half-lowered upper lids or fully closed natural lids with everything outside the eyes preserved. Built-in image generation produced the four revised static PNGs and the two unchanged blink PNGs.
