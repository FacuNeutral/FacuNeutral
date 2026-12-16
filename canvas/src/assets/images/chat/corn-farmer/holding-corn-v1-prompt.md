# Farmer holding corn — v1

Generated with the built-in image generation tool. Source: `../chicken-farmer/sheets/holding-hen-v1.png`.

## Prompt

Use case: precise-object-edit. Edit the supplied 2-by-2 four-frame farmer sprite sheet. It is the ONLY identity, pose, style, and layout reference. Keep exactly the same farmer in exactly the same position in EACH corresponding cell, same face, closed-mouth smile, open golden eyes, brown bun, orange headband, orange shirt, blue overalls, hand-painted 3D volume and brushwork. Replace the white hen in all four cells with a full bulging tan burlap sack of yellow corn kernels. The open folded sack mouth must visibly show a heap of loose golden maize kernels, not corn cobs. The farmer holds the heavy sack snugly against her lower chest using the same cradling arms and hands; change finger contact only as necessary for natural support. Preserve the original tiny progressive pose differences in row-major order: top-left frame 1, top-right frame 2, bottom-left frame 3, bottom-right frame 4. It is a subtle continuous idle animation, not four unrelated poses. Lock camera, framing, relative scale, face landmarks, palette, exposure, painted highlights and texture across all four frames. Keep all headband tips, bun, elbows and the complete sack inside each square cell with transparent padding. Do not make character larger. Exactly four equal square cells in a 2x2 layout, no gutters, no grid, no labels, no text. Target sheet 1254x1254 pixels, cells 627x627. Genuine transparent background including all gaps. No hen or bird remains. No backdrop, floor, cast shadow, extra props or watermark.

## Assets and playback

- Untouched transparent source sheet: `sheets/holding-corn-v1.png`, 1254 × 1254.
- Row-major grid: 2 columns × 2 rows; originals: 627 × 627; runtime derivatives: 300 × 300.
- Registered as `corn-farmer`, clip `holding-corn`; same 240 ms cadence and four-frame order as `chicken-farmer`.
- All four originals passed the Portrait Animation Editor technical checks; alpha range 0–255, no edge contact.
- Frame 2 has a 3.344 px silhouette-centroid warning. Native sheet and editor comparison inspected; slight generated paint/pose differences remain. Pending user review, not user-approved.
- Report, editor screenshot and playback: `canvas/output/portrait-review/corn-farmer-v1/` from repository root. The report endpoint was redirected to that folder during testing because writing the default `.canvas-test` directory failed with EPERM; original-image checks were unchanged.
