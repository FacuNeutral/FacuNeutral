# Farmer idle v4

Generated with the built-in image generation tool on 2026-10-30. The user chose independently AI-regenerated frames rather than localized deterministic deformation. These outputs are pending user review.

## Shared prompt constraints

Create one separate farmer portrait animation PNG per call, preserving the supplied neutral portrait's identity, face, open eyes, smile, gaze, head position, painted texture, camera, scale, lighting, brown bun, orange tied headband, orange shirt, blue overalls and rounded transparent bust cutout. Change only minimal breathing in shoulders/chest and the existing loose hanging curls toward the viewer's right. Maintain 1254 × 1254 registration and genuine alpha. No sheets, ghosting, opacity blending, backgrounds, redesign or text.

## Frame prompts and reference roles

- `idle-v4-05.png`: Neutral portrait as sole identity/registration anchor. Requested shoulders/chest lifted about one source pixel and loose curl tips displaced about two pixels, tapering to fixed roots. The generated excursion exceeded the prompt target; retain actual output rather than claiming measured prompt accuracy.
- `idle-v4-01.png`: Neutral as identity anchor and frame 05 as peak motion reference. Requested an inbetween only 20 percent from neutral to peak, especially keeping the right hanging curl much closer to neutral.
- `idle-v4-02.png`: Neutral as identity anchor, frame 01 as preceding pose and frame 05 as peak. Requested one tiny step beyond frame 01, at 40 percent total excursion.
- `idle-v4-03.png`: Neutral as identity anchor, frame 02 as preceding pose and frame 05 as peak. Requested one third of the distance from frame 02 toward frame 05.
- `idle-v4-04.png`: Neutral as identity anchor, frame 03 as preceding pose and frame 05 as peak. Requested the halfway position between frames 03 and 05.

Prompt percentages are artistic targets, not measured displacement. Original-resolution editor tests passed for all five PNGs, each 1254 × 1254 RGBA with alpha extrema 0–255. The comparison flags broad changes and some centroid shifts above three source pixels; small incidental paint differences remain. These automated checks do not certify naturalness or user approval.

Runtime: five distinct generated frames at 140 ms, reversed through the same four inbetweens, then the exact neutral. Preserve existing zero pauses, blink/rear clips and cycle order. Originals remain in `originals/`; runtime derivatives are 300 × 300.
