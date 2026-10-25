import type { EnvironmentPlacement } from "../../../shared/environmentModel";

export type SensorType = "sensor-01" | "sensor-02" | "sensor-camera";
export type SensorWind = "static" | "breeze" | "wind" | "gusts";
export type SensorLedMode = "steady" | "data" | "blink" | "off";
export interface SensorSettings { cameraMotion?: boolean; cameraScan?: boolean; cameraScanColor?: string; cameraScanAngle?: number; cameraScanThickness?: number; sensorLedMode?: SensorLedMode; sensorWindLines?: boolean }
export type SensorPlacement = EnvironmentPlacement & SensorSettings & { sensorWind?: string };
export const SENSOR_WIND_OPTIONS: { id: SensorWind; label: string }[] = [
   { id: "breeze", label: "Brisa" }, { id: "wind", label: "Viento sostenido" },
   { id: "gusts", label: "Ráfagas" }, { id: "static", label: "Sin viento" },
];
export const SENSOR_LED_OPTIONS: { id: SensorLedMode; label: string }[] = [
   { id: "steady", label: "Fijo" }, { id: "data", label: "Recepción de datos" },
   { id: "blink", label: "Encender / apagar" }, { id: "off", label: "Apagado" },
];
export const sensorWind = (value?: string): SensorWind => value === "static" || value === "wind" || value === "gusts" ? value : "breeze";
