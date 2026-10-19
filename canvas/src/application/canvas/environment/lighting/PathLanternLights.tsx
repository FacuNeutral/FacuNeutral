import type { EnvironmentPlacement } from "../../shared/environmentModel";
import { resolveTimeOfDay } from "./timeOfDay";

/** Broad overlapping pools share one dimmer, without extra shadow maps. */
export default function PathLanternLights({ placements, hour, intensity = 1 }: { placements: (EnvironmentPlacement & { lightIntensity?: number })[]; hour: number; intensity?: number }) {
   const night = resolveTimeOfDay(hour).stars;
   if (intensity <= 0) return null;
   return <>{placements.map(({ id, position = [0, 0, 0], scale = 1, lightIntensity = 1 }) =>
      <pointLight key={id} position={[position[0], position[1] + 0.42 * scale, position[2]]}
         color="#ffd08a" intensity={(4 + night * 10) * intensity * lightIntensity} distance={7 * scale} decay={2} />)}</>;
}
