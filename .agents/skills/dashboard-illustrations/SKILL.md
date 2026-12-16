---
name: dashboard-illustrations
description: "Trigger: dashboard drawing, SVG illustration, corral artwork, animated wind. Create compact vector illustrations for dashboard cards."
license: Apache-2.0
metadata:
  author: "poultry-track"
  version: "1.0"
---

## Activation Contract

Use for creating or restyling a dashboard card illustration in the corral reference style.

## Hard Rules

- Use an inline SVG with a viewBox and a clear silhouette at mobile card size.
- Build depth with filled facets, muted material colors, subtle gradients, fine lit edges, and a soft ground shadow. Keep interior detail secondary to the silhouette.
- Scope animation to the illustrated effect. Respect reduced motion, keep decorative art hidden from assistive technology, and use unique IDs for SVG definitions.

## Decision Gates

- Use a static illustration for an object without a requested motion cue.
- For airflow, follow the corral reference with separate curved paths and staggered moving highlights.

## Execution Steps

1. Inspect the reference image and SVG source. Match the visual density and depth to the destination card.
2. Build the large planes first, then add material lines, edge highlights, and any requested motion.
3. Check the result in the mobile dashboard with `renderMode=off`. Check reduced motion for animated art.

## Output Contract

Report the illustration and where it renders. Note whether mobile rendering and reduced motion were verified.

## References

- [Corral illustration rendered in the dashboard](references/corral.svg)
- [Corral SVG and airflow paths](../../../portfolio/app/poultry-track/use-cases/dashboard/ui/CorralIllustration.tsx)
