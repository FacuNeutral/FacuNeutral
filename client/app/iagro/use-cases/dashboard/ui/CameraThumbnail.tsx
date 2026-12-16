import type { CSSProperties } from "react";
import { useTransitionHour } from "@/iagro/use-cases/components/useTransitionHour";
import { resolveTimeOfDay } from "@/iagro/use-cases/canvas/environment/lighting/timeOfDay";

export interface CameraLighting {
   hour: number;
   hourTransitionSeconds: number;
}

export function useCameraThumbnailLighting(lighting: CameraLighting): CSSProperties {
   const hour = useTransitionHour(lighting.hour, lighting.hourTransitionSeconds);
   const { sun, stars } = resolveTimeOfDay(hour);
   const lowSun = Math.max(0, (12 - sun.position[1]) / 5) * (1 - stars);
   return {
      "--camera-exposure": 1 - lowSun * .10,
      "--camera-tint": sun.color,
      "--camera-tint-strength": .12 + lowSun * .32,
      "--camera-night-opacity": stars,
   } as CSSProperties;
}

export default function CameraThumbnail({ name, dayImage }: { name: string; dayImage?: string }) {
   const imageBase = `${import.meta.env.BASE_URL}illustrations/cameras/${name}`;
   return <span className="farm-camera-thumbnail" aria-hidden="true">
      <img className="farm-camera-day" src={dayImage ?? `${imageBase}-painted.webp`} alt="" width={384} height={216} />
      <img className="farm-camera-night" src={`${imageBase}-night.webp`} alt="" width={384} height={216} />
   </span>;
}
