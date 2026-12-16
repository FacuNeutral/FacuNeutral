export type RockVariant = "plain" | "moss";

/** GLB accessor bounds, normalized to one meter in Rock.tsx and placed at 85 cm. */
const dimensions = (width: number, height: number, depth: number) => ({
   scale: 0.85, height: 0.85, width: width / height * 0.85, depth: depth / height * 0.85, groundOffset: 0,
});

export const ROCK_DIMENSIONS = {
   plain: dimensions(0.907073975, 0.680725098, 0.974578857),
   moss: dimensions(0.822998047, 0.743545532, 0.977539062),
};
