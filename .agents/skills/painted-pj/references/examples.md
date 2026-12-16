# Reference-driven examples

These are prompt examples, not additional generated assets. Inspect the linked images through the skill entrypoint before using them.

## Refine the approved farmer

Request: keep the farmer's face, bun, orange shirt, blue overalls and honey-gold eyes; improve the painted surface.

Use `assets/reference-farmer.png` as the edit target, identity and pose reference. Use `assets/reference-painted-planes.png` only for broad warm highlights, cooler shadow masses and flowing pigment strokes. Preserve the smile and anatomy. Keep both headband tips intact using `assets/reference-headband-knot.png` as construction evidence. Deliver one transparent bust with the same rounded lower edge.

## A different character in the same presentation

Request: an elderly veterinarian with silver hair, brown eyes and a green work jacket.

Use the approved farmer only for pose, framing, rounded silhouette and hand-painted 3D finish. Create the requested older face, hair, eye color and clothing. Preserve age through coherent facial planes rather than pore noise. Do not inherit the farmer's youthful proportions, orange headband or overalls. Keep the portrait legible inside an imagined circular dialogue crop.

## Character with an animal companion

Request: the approved farmer gently holding a small ivory hen beside her shoulder.

Preserve the farmer's identity and reference pose, allowing the arms to support the requested companion. Keep the hen's head and the farmer's face clearly separated and visible inside the circle-safe region. Paint feathers as grouped curved ivory strokes with warm cream lights and muted cool shadows, matching the portrait's sculptural volume. Maintain a unified curved lower cutout and alpha gaps between subjects. Do not add a farm scene.

## Character with environmental accents

Request: a forest guide with a few fireflies and drifting leaves.

Keep the guide in the reference bust pose and rounded avatar silhouette. Place a small number of painted leaves and subtle firefly glows around the shoulders, away from the eyes and smile. Leave most surrounding pixels transparent and keep the face dominant at thumbnail size. Do not add an opaque forest background or a full-screen haze.

## Light rain, protective hands and a blink

Request: preserve the supplied farmer's details, add restrained wet droplets and mild concern, raise both hands above the head to shelter from rain, and suggest walking through a slight forward inclination. Generate open, half-blink and closed-blink sources with consistent warm illumination. Preserve the exact neutral file for the loop return; do not brighten or darken the full portrait during eyelid changes.

Generated example, pending user review: `canvas/src/assets/images/chat/farmer-rain-v1/`, with full-resolution sources under `originals/` and prompt/integration notes in `generation-notes.md`. The canvas animation editor lists it as **Guía de la granja · lluvia**. Its test weather is independent of scenario weather. Render rain, rain with hail, and leaves with white curled wind trails in a transparent foreground layer that extends beyond the circular backing; do not bake changing particles into blink frames.
