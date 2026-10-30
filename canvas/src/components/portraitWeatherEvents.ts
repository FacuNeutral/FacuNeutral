export const PORTRAIT_WEATHER = {
  none: "Sin evento", rain: "Lluvia", hail: "Lluvia con granizo", wind: "Viento con hojas",
} as const;
export type PortraitWeatherEvent = keyof typeof PORTRAIT_WEATHER;
