export const PORTRAIT_WEATHER = {
  none: "Sin evento", rain: "Lluvia", hail: "Lluvia con granizo", wind: "Viento con hojas", "wind-soft": "Viento suave con hojas", straw: "Pajales",
} as const;
export type PortraitWeatherEvent = keyof typeof PORTRAIT_WEATHER;
