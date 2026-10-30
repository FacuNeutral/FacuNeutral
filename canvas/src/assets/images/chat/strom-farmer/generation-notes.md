# strom-farmer

## Active compact-curl revision (v13, 2026-10-30)

The eight active frames are `originals/wind-v13-01.png` through `wind-v13-04.png` and `originals/blink-v13-01.png` through `blink-v13-04.png`, with matching 300 × 300 runtime derivatives in this folder. Created with the built-in image-generation tool, using the former standalone wind-01/wind-04 portraits as identity and successful clothing/left-hair references, and blink-02 for closed eyelids. Viewer-right cheek curls are compact and move gently instead of extending outward. Both elbows are complete with transparent margins. The original left-side hair and fabric flutter informed the regenerated poses; their pixels are not unchanged.

The untouched source is `sheets/wind-v12.png` (1774 × 887 RGBA); prompt history is in `sheets/wind-v10-prompt.txt`, `wind-v11-prompt.txt` and `wind-v12-prompt.txt`. Attempts v10 and v11 are rejected because their grid cells clip or overlap the character. The successful v12 sheet contains four open-eye poses followed by matching half-closed, closed, closed and reopening poses. Raw crops remain as v12 originals. The extractor uniformly normalizes the entire sheet onto a 1776 × 888 lattice (444px square cells), without independent silhouette fitting. The whole blink row receives +28px vertical translation, matching bun/hand/body landmarks with the open-eye row. The v13 extraction manifest records this shared correction and all eight non-touching alpha bounds. Full-resolution originals remain 444 × 444 with alpha range 0–255.

The breeze now plays 01 → 02 → 03 → 04 → 03 → 02, removing the previous jump from 04 directly to 01. Existing 170ms breeze timing, three repeats, zero pauses and 100ms moving-blink timing are preserved. Full cycle: 3860ms. The base is the exact new wind-01 source/derivative, with no old/new portrait mixing or crossfades.

All eight originals passed the live Portrait Animation Editor checks in `canvas/.canvas-test/portraits/strom-v13/` before compression. Native originals, matching blink poses, base return and avatar playback were visually reviewed. Eight warnings remain for broad changes and centroid shifts in poses 3–4: maximum 6.368 source pixels. Minor generative paint/registration variation remains; this is recorded, not suppressed. Review hashes indicate agent review only; user approval is pending. Runtime derivatives total 764106 bytes from 1564131 bytes of accepted originals. Prior standalone assets remain available for recovery. The seven focused portrait schema/timeline tests and production Vite build passed. Existing build warnings concern the missing duck vertex-color model, outdated Browserslist data and large bundles.

## Historical standalone activation

The standalone full-portrait originals and runtime copies ("wind-01.png" through "wind-04.png" and "blink-01.png" through "blink-04.png") are active again at the user's request. Sheet-extracted v5 frames are inactive. Playback order and timing are unchanged.

## Historical sheet-based revision (inactive)

The previous eight frames came from ONE built-in generated sprite sheet, `sheets/wind-v4.png` (1774 × 887 RGBA). Earlier sheet attempts had clipped elbows and are rejected source attempts. The final sheet reconstructs complete elbows with transparent margins; viewer-right loose curls stay compact and downward. The generation prompt is saved in `sheets/wind-v4-prompt.txt`.

`extract-sheet.mjs` uniformly maps the 4 × 2 sheet to 1200 × 600, then extracts eight 300 × 300 frames. The second row was 26 output pixels higher; a shared +26px vertical translation aligns the whole blink row without changing individual silhouettes. Raw unaligned v4 crops and the untouched generated sheet remain available. Active aligned sources are `originals/wind-v5-01.png` through `wind-v5-04.png` and `originals/blink-v5-01.png` through `blink-v5-04.png`. The cell map and alpha bounds are in `originals/wind-v5-01-sheet.json`. No significant alpha touches a cell edge; right margins are 13–20px. Runtime copies are byte-identical because extracted frames are already 300 × 300.

Existing frame IDs, ordering and timing were preserved, including the user's 100ms blink. Only asset paths changed. All eight registered originals passed live editor checks in `.canvas-test/portraits/strom-sheet-v5`, with seven retained registration/broad-change warnings. Small generative pose/paint differences remain toward pose four; technical success is not user approval. Native crops and live avatar playback were visually inspected.

Leaves now use independent randomized periods, phases, heights, scales and rotations. Each completed pass chooses a new curved vertical trajectory, with an invisible interval between passes. CSS pause and reduced-motion behavior still apply. Five curl/wake paths remain unchanged.

## Historical standalone-frame revision

Created with the built-in image-generation tool on 2026-10-30. Generated images remain pending user review.

## Identity and source files

The exact rain guide at `../farmer-rain-v1/originals/neutral.png` is the identity, pose and lighting anchor. A byte-identical copy is retained as `originals/neutral.png` for provenance. It is not part of the moving sequence. The runtime base is `wind-01.png`, avoiding a jump from the rain silhouette into the established wind pose.

Eight generated full-resolution RGBA originals are 1254 × 1254 with alpha extrema 0–255. Runtime derivatives are 300 × 300, exported only after individual original-image checks and visual inspection. Never independently crop or recenter the frames.

## Prompt set

Shared instructions: create one transparent registered PNG; preserve facial identity, gaze, concerned smile, hands raised above the head, body, rounded cutout, costume, droplets, painted texture, warm exposure, white balance, shadows and highlights. No background, contact sheet, text, baked wind lines or particles. Move loose face-side curls and flexible shirt edges; barely move the headband and gathered bun. Tied hair must not swing.

- `wind-01`: edit the exact rain anchor; gently deflect cheek curls toward viewer right, requesting about 4 source pixels, sleeve/collar edges about 2 pixels, headband/bun under 1 pixel.
- `wind-02`: rain anchor plus wind-01 continuity input; progress cheek curl tips rightward, requesting 8 pixels, cloth 4 pixels, headband/bun at most 1–2 pixels.
- `wind-03`: edit wind-02; advance existing curl tips another 3 pixels and flexible cloth another 2 pixels, without enlarging or lengthening the hair. Preserve face and hands.
- `wind-04`: edit wind-03; another 3-pixel tip progression and 2-pixel cloth ripple for the peak. Almost fixed gathered bun and barely moving headband.
- `blink-01`: edit wind-01, lowering only both upper lids halfway; preserve its wind pose, painted colors and lighting.
- `blink-02`: edit wind-02, fully closing both eyes with natural lash arcs and no visible iris or eye white. Preserve wind pose and illumination.
- `blink-03`: wind-03 is the edit target; blink-02 supplies only closed-lid continuity. Fully closed eyes on the third wind pose.
- `blink-04`: wind-04 is the edit target; blink-01 supplies only halfway-lid continuity. Half-open lids for reopening on the fourth wind pose.

Pixel amplitudes above are prompt requests, not measured guarantees. Generated curls move farther than requested and stationary paint is not pixel-identical. The original reports retain centroid and broad-change warnings; these are not suppressed or treated as naturalness approval.

## Playback

`portrait-animations.json` registers a separate character named and identified exactly `strom-farmer`, with `previewWeather: wind`. Existing rain and regular guide records are preserved. The weather preview belongs to this character in the portrait editor; scenario control logic remains caller-owned.

The breeze plays 01 → 02 → 03 → 04 → 03 → 02 at 170 ms per frame, repeated three times. The moving blink plays wind-01 (170 ms) → blink-01 → blink-02 → blink-03 → blink-04 (55 ms each) → wind-04 (140 ms) → wind-03 → wind-02 (170 ms each). The next cycle returns to exact wind-01. Full cycle: 3930 ms, zero inserted pauses, discrete fully opaque swaps.

The wind foreground uses five distinct SVG paths and two normalized dash windows per path: a short bright leading stroke and a longer faint wake. Each stroke draws along its path and erases from the tail on staggered CSS timelines. Leaf shapes and leaf motion are preserved. Both layers honor pause and reduced-motion behavior.

## Verification

Each generated original passed its own live Portrait Animation Editor candidate test before compression. The complete eight-frame original cycle also passed technical checks, with 11 retained warnings for silhouette displacement and broad visual differences. Reports, full-resolution copies, editor screenshots and playback recordings are under `canvas/.canvas-test/portraits/strom-*`. Visual inspection covered the full-resolution originals, native-size editor mode, animated sequence and avatar preview. User approval is pending.

The retained source anchor plus eight frames total 16,598,129 bytes. Nine 300 × 300 derivatives total 1,404,371 bytes (91.54% smaller); only the eight authored frames are decoded by the active player.

The six focused portrait schema/timeline tests, changed-component ESLint and production Vite build passed. Live browser review confirmed eight decoded runtime frames with exactly one visible, five distinct wind curves, five unchanged leaves, and all ten stroke/wake layers paused together. Resuming restored CSS drawing playback. Build warnings include the existing missing duck model reference and large JavaScript bundle.
