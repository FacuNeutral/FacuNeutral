export const PORTRAIT_TINTS = {
  auto: "Automático según hora y clima",
  day: "Día · Sin filtro",
  morning: "Mañana · Rosado",
  evening: "Tarde · Naranja y amarillo",
  night: "Noche · Violeta",
  cloudy: "Nublado · Gris azulado",
} as const;

export type PortraitTint = keyof typeof PORTRAIT_TINTS;
export type PortraitTintColor = "morning" | "evening" | "night" | "cloudy";
export type PortraitTintColors = Record<PortraitTintColor, string>;
export type PortraitSkyWeather = "clear" | "overcast" | "drizzle" | "rainy" | "hail" | "hailstorm";

export const DEFAULT_PORTRAIT_TINT_COLORS: PortraitTintColors = {
  morning: "#ff7aab",
  evening: "#ffa83b",
  night: "#915cdb",
  cloudy: "#8298ab",
};

/** Match the simulated weather card's day boundaries. */
export function portraitTintPhase(hour: number): Exclude<PortraitTint, "auto" | "cloudy"> {
  const time = ((hour % 24) + 24) % 24;
  return time < 5 || time >= 20 ? "night" : time < 9 ? "morning" : time >= 16.5 ? "evening" : "day";
}

/** Mix a small amount of ambient color into RGB while preserving source alpha. */
export function portraitTintMatrix(hour: number, mode: PortraitTint, intensity: number, weather: PortraitSkyWeather = "clear", colors: PortraitTintColors = DEFAULT_PORTRAIT_TINT_COLORS): string | undefined {
  const phase = mode === "auto" ? weather === "clear" ? portraitTintPhase(hour) : "cloudy" : mode;
  const amount = Math.min(1, Math.max(0, intensity)) * 0.24;
  if (phase === "day" || amount === 0) return undefined;
  const color = colors[phase];
  const rgb = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16) / 255);
  const keep = 1 - amount;
  return `${keep} 0 0 0 ${rgb[0] * amount} 0 ${keep} 0 0 ${rgb[1] * amount} 0 0 ${keep} 0 ${rgb[2] * amount} 0 0 0 1 0`;
}
