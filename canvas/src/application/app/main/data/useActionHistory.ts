import { dashboard } from "../config/dashboard";
import { createContext, useContext, useState } from "react";

export type ActionKind = "camera" | "scan" | "ventilation" | "window" | "alerts" | "silo" | "device" | "profile" | "theme";
type RecordAction = (kind: ActionKind, title: string, detail: string, options?: { group?: string; area?: string }) => void;
export const ActionContext = createContext<RecordAction>(() => {});
export const useRecordAction = () => useContext(ActionContext);

export interface FarmAction {
   id: number;
   kind: ActionKind;
   title: string;
   minute: number;
   detail: string;
   area: string;
   group?: string;
}

const corral = dashboard.corrals[0].name;
const areas: Record<ActionKind, string> = {
   ventilation: corral, window: corral, scan: corral, camera: "Exterior",
   silo: "Reservas", device: "Dispositivos", alerts: "Mi Granja", profile: "Mi perfil", theme: "Aplicación",
};

function sampleActions(now: number): FarmAction[] {
   const samples: [number, ActionKind, string, string, string?][] = [
      [4, "camera", "Uso de cámara «Corral A 01»", "Se ajustó el encuadre del corral.", corral],
      [11, "ventilation", "Ventilación encendida", "Se activaron los ventiladores en modo manual."],
      [16, "scan", "Uso del escáner", "Se inició un recuento infrarrojo en el corral A."],
      [28, "window", "Ventana lateral abierta", "Se abrió la ventana del lado norte del galpón."],
      [36, "alerts", "Umbrales actualizados", "El aviso de agua se configuró al 25 %."],
      [42, "camera", "Uso de cámara «Exterior 02»", "Se revisó el acceso al galpón con visión infrarroja."],
      [55, "silo", "Prioridad de silo actualizada", "Se marcó el silo de maíz como importante."],
      [67, "ventilation", "Ventilación automática", "Se activó el control según el nivel de amoníaco."],
      [81, "camera", "Horario de detección actualizado", "Se programaron avisos de movimiento de 20 a 6 h."],
      [95, "device", "Dispositivo renombrado", "La cámara de acceso pasó a llamarse Exterior 02.", "Exterior"],
   ];
   return samples.map(([offset, kind, title, detail, area = areas[kind]], index) => ({
      id: -index, minute: (now + 1440 - offset) % 1440, kind, title, detail, area,
   }));
}

export function useActionHistory(minute: number) {
   const [actions, setActions] = useState(() => sampleActions(minute));
   const record: RecordAction = (kind, title, detail, { group, area = areas[kind] } = {}) => {
      setActions(previous => {
         const latest = previous[0];
         const entry = { id: (latest?.id ?? 0) + 1, kind, title, detail, minute, area, group };
         return [entry, ...(group && latest?.group === group ? previous.slice(1) : previous)];
      });
   };
   return { actions, record };
}
