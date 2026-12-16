# Sensor portrait animation — revision 3

## Additional breeze frames (current)

Two additional built-in AI frames are active: `idle-v3-05.png` and `idle-v3-07.png`. Their originals remain 1254 × 1254 RGBA and matching runtime derivatives are 300 × 300. Compression reduced their combined 3,454,955 bytes to 284,580 bytes (91.76%).

The third generated candidate, `originals/idle-v3-06.png`, was explicitly rejected by the user because its hair expanded too far. It was deleted during the requested unused-image cleanup, together with both obsolete idle-v1 sheets. Only the six active originals (including the base) and their six runtime derivatives remain in this portrait folder.

Current idle order: 01 → 02 → 07 → 05 → 05 → 05 → 07 → 02 → 01, repeated twice, followed by the existing unchanged blink. This reverses through the same images to the exact base. Preserve the user's saved 200 ms clip timings, zero pauses and repeat counts; the complete cycle is 4800 ms. There are six active unique images. The earlier four-frame/420 ms descriptions below record the preceding revision.

Prompt set: 05 requests a tiny progressive outer-curl-tip breeze and existing shirt-fold motion from the exact neutral, with fixed roots, face/head, sensor/hand, lighting and registration; 06 requested the next position but was rejected for expanded hair; 07 requests a halfway inbetween of existing 02 and 05 with the same invariants. Pixel displacement prompts were targets, not measured guarantees. All were generated as standalone transparent images with the built-in tool.

Original and reduced full-cycle checks pass for all six active images with zero warnings after removing 06. Native/base comparisons and avatar playback were inspected before runtime compression. Reviews remain pending user approval. Reports and recordings: `canvas/.canvas-test/portraits/sensor-man-v3-breeze/` and `sensor-man-v3-breeze-runtime/`.

## Previous four-frame revision

Four standalone AI frames replaced the active eight-cell sheet. Historical idle-v1 sheets were subsequently deleted during unused-image cleanup.

- Originals: originals/idle-v3-01.png through idle-v3-04.png, each1254×1254 RGBA at generated resolution.
- Runtime: matching filenames, each300×300 RGBA, standard Chromium Canvas2D compression. Total6,917,598→564,936 bytes (91.83% smaller). No per-frame cropping or recentering.
- States: neutral, tiny breeze with slightly dimmer lamp, half blink, closed blink. The hand/device are nearer the chest and almost motionless.
- All frames inherit420ms. Idle repeats twice before blink; cycle10080ms. Reused open-eye holds preserve scheduling with four unique images.
- Existing circular-left/open-right mask and artwork dimensions remain unchanged. Actual dialogue fixture confirms174×175 CSSpx.
- Applied to Sistema / Especialista IoT. AI edits are not claimed pixel-identical outside the intended changes; user visual review remains pending.

## Tool and prompt set

Built-in image generation with actual alpha. Frame1 uses the user-supplied portrait, requesting only translation of sensor/gripping hand/forearm about7% of canvas width toward the chest, retaining device size/orientation, complete fingers, natural wrist connection and rounded bust boundary. Face/head geometry, placement, scale, gaze, painting, lighting and clothing are explicitly locked.

Frames2–4 use generated frame1 as the sole edit/registration anchor and repeat those invariants:

1. Neutral: centered hand/sensor; open eyes and medium-bright red lamp.
2. Idle: only1px-target outer curl/shirt-fold breeze, slightly dimmer lamp, at most1px-target hand/device movement. Prompt amplitudes are targets, not measured guarantees.
3. Half blink: only upper eyelids halfway closed, preserving eye corners and brows.
4. Closed blink: only natural eyelid closure, preserving eyelash arcs and brows.

## Review

Each original was checked in the Portrait Animation Editor before compression. Initial candidate comparison correctly rejected1254px against the previous627px base; registering the new full-size base resolved the mismatch without resizing. Final four-original and runtime reviews pass with zero metric warnings. Native comparisons, original/reduced playback and real dialogue layout were visually inspected. Metrics do not certify naturalness or user approval; authored reviews remain pending.

Reports/captures/recordings: canvas/.canvas-test/portraits/sensor-man-v3/ and sensor-man-v3-runtime/. Eight focused schema/timeline/sheet tests pass. No3D model changed.
