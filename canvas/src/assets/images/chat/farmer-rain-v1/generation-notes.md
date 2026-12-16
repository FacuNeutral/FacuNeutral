# Farmer rain portrait v1

Created with the built-in image-generation tool on 2026-10-30. Generated outputs are pending user review.

Identity source: `../farmer-photo.png`. Preserve youthful facial proportions, freckles, honey-gold eyes, brown curled bun, orange knotted headband and shirt, blue denim overalls, brass clasps and hand-painted surface.

## Prompt set

- Neutral: same identity and warm illumination, a few light rain droplets, subtle concern, both hands raised like a small roof above the head, slight forward inclination suggesting walking. Transparent square chest-up portrait with rounded lower edge. No baked falling rain or backdrop.
- Half blink: edit only the upper eyelids to halfway closed, using the exact neutral as anchor. Lock canvas, registration, hands, face, droplets, clothing, brushwork, exposure, white balance, shadow masses and highlights.
- Closed blink: exact neutral as identity/registration anchor and half blink as continuity reference. Fully close both eyelids with natural lash arcs. Preserve all other features and lighting. No iris visible.

Full-resolution originals are retained in `originals/`; runtime derivatives use 300 × 300 only after original-image testing. Do not independently crop or recenter frames. Play neutral → half (65 ms) → closed (85 ms) → half (65 ms) → exact neutral (65 ms), with 3200 ms open-eye rest between gestures. The walking impression is in the static pose; this is not a walk cycle.

## Weather integration

`farmer-rain` is a separate selectable portrait variant in the animation editor. Its `previewWeather` selects the test simulator only. It does not change the scenario's saved sky or overwrite the normal `farmer` portrait.

`AnimatedPortrait` accepts a controlled `weather` prop (`none`, `rain`, `hail`, `wind`); omitted means none. Scenario controllers can supply the current event on each render. `PortraitWeather` is also reusable as a sibling above a masked portrait when effects must extend outside that mask. Do not read `previewWeather` as the scenario's event source.

The foreground layer includes space above and beside the circular backing. Rain, rain plus bouncing hail, and leaves plus white curled wind trails use transparent SVG/CSS loops. It does not modify or relight the portrait pixels. Reduced-motion preferences hide particles; the simulator pause stops both portrait and weather.

## Verification

All three 1254 × 1254 originals passed the canvas portrait checks individually and as the authored cycle, with alpha range 0–255 and no technical warnings. Full-resolution reports, editor captures and cycle recordings are retained under `canvas/.canvas-test/portraits/rain-*`. Visual checks include original sources, native-size editor inspection and the reduced avatar. Stationary sample colors remained within a few RGB levels; generative paint differences remain possible and the frames are not pixel-identical outside the eyelids. No abrupt global relighting was observed in review. User approval remains pending.

The three 300 × 300 PNG derivatives total 455,053 bytes, down from 5,526,795 original bytes (91.77% smaller), with preserved transparency. Browser checks passed for both characters across all events, per-character saving/reload, pause and reduced motion. The six focused portrait/timeline tests, changed-file ESLint and Vite build passed. The project TypeScript check reports existing errors in loading, 3D farmer clips, EnvironmentDesigner, calendar/chart/resizable components and the editor document slice; none reference the changed portrait/weather files.
