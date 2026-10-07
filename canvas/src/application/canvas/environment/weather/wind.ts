//* @type Helper
//* @context Canvas
//* @utility Deterministic breeze model: natural direction, gust waves and closed-form travelled distance shared by shaders and particles.

/** Gust waves as [angular speed, phase, amplitude]; amplitudes add up to 1 so gusts stay in [-1, 1]. */
const GUST_WAVES: readonly [number, number, number][] = [
   [0.23, 0, 0.55],
   [0.61, 1.7, 0.3],
   [1.37, 4.1, 0.15],
];

/** Same gust curve as `gustAt`, for GLSL shaders. */
export const GUST_GLSL = `float gustAt(float t) { return ${GUST_WAVES.map(([w, p, a]) => `${a.toFixed(3)} * sin(${w.toFixed(3)} * t + ${p.toFixed(3)})`).join(" + ")}; }`;

/** Gust curve in [-1, 1] at time `t` (seconds). */
export function gustAt(t: number) {
   return GUST_WAVES.reduce((sum, [w, p, a]) => sum + a * Math.sin(w * t + p), 0);
}

/** Base speed (world units / s) and gust share for a wind slider value in [0, 1]. */
export function windProfile(wind: number) {
   const w = Math.min(1, Math.max(0, wind));
   return { speed: 0.12 + 2.4 * w, gust: 0.25 + 0.5 * w };
}

/** Instant wind speed; always positive so particles never travel backwards. */
export function windSpeedAt(t: number, wind: number) {
   const { speed, gust } = windProfile(wind);
   return speed * (1 + gust * gustAt(t));
}

/** Distance travelled since t = 0: exact integral of `windSpeedAt`, so every consumer stays in sync without per-frame state. */
export function windTravel(t: number, wind: number) {
   const { speed, gust } = windProfile(wind);
   const waves = GUST_WAVES.reduce((sum, [w, p, a]) => sum + (a / w) * (Math.cos(p) - Math.cos(w * t + p)), 0);
   return speed * (t + gust * waves);
}

/** Horizontal wind direction [x, z] for a scene seed: a diagonal breeze across the isometric view, varied per scene. */
export function windDirection(seed = 1): [number, number] {
   const jitter = (((seed * 0.6180339887) % 1) + 1) % 1 - 0.5;
   const angle = -0.35 + jitter * 0.6;
   return [Math.cos(angle), Math.sin(angle)];
}
