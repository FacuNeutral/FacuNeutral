import type { Scenario, SceneObject } from "../../data/scenarioSchema";
import { sandboxDimensions } from "./sandboxSizing";
import { objectTerrainSupport } from "../terrain/terrainSurface";
import { TILE_SIZE } from "../terrain/terrain.types";

/** Place the sensor's back against plaster, with its center at 60% of wall height. */
export function mountSensorOnNearbyWall(scene: Scenario, sensor: SceneObject): SceneObject {
   if (sensor.object !== "sensor-01") return sensor;
   let best: SceneObject | undefined;
   let distance = TILE_SIZE / 2;
   const device = sandboxDimensions(sensor);
   for (const wall of scene.objects) {
      if (wall.object !== "enclosure" || !["wall", "wall-corner", "wall-window", "wall-fan"].includes(wall.variant ?? "")) continue;
      const angle = wall.rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
      const dx = sensor.position[0] - wall.position[0], dz = sensor.position[2] - wall.position[2];
      const localX = c * dx - s * dz, localZ = s * dx + c * dz;
      // Corners have a second three-meter panel running from (1.5, 0) to (1.5, 3).
      const panels = [{ u: localX, v: localZ, turn: false }];
      if (wall.variant === "wall-corner") panels.push({ u: localZ - 1.5 * wall.size, v: 1.5 * wall.size - localX, turn: true });
      for (const panel of panels) {
         const halfWidth = device.depth * sensor.size / 2;
         const limit = 1.38 * wall.size - halfWidth;
         const wallHeight = sandboxDimensions(wall).height * wall.size;
         if (limit < 0 || device.height * sensor.size > wallHeight) continue;
         let u = Math.max(-limit, Math.min(limit, panel.u));
         // Keep the device on solid plaster rather than over a window or fan opening.
         const opening = wall.variant === "wall-window" ? 0.9 : wall.variant === "wall-fan" ? 0.65 : 0;
         if (opening && Math.abs(u) < opening * wall.size + halfWidth) {
            u = (u < 0 ? -1 : 1) * (opening * wall.size + halfWidth);
            if (Math.abs(u) > limit) continue;
         }
         const side = panel.v < 0 ? -1 : 1;
         const v = side * (0.07 * wall.size + device.width * sensor.size / 2 + 0.008);
         const next = Math.hypot(panel.u - u, panel.v - v);
         if (next > distance) continue;
         distance = next;
         const x = panel.turn ? 1.5 * wall.size - v : u;
         const z = panel.turn ? 1.5 * wall.size + u : v;
         const position: SceneObject["position"] = [wall.position[0] + c * x + s * z, 0, wall.position[2] - s * x + c * z];
         const center = Math.min(wallHeight - device.height * sensor.size / 2, wallHeight * 0.6);
         position[1] = wall.position[1] + center - device.height * sensor.size / 2 +
            objectTerrainSupport(scene, wall).height - objectTerrainSupport(scene, { ...sensor, position }).height;
         // The procedural device preserves +X front; the plaster normal is local +/-Z.
         const rotation = ((wall.rotation + (panel.turn ? 270 : 0) + (side > 0 ? 270 : 90)) % 360) as SceneObject["rotation"];
         best = { ...sensor, position, rotation, free: true };
      }
   }
   return best ?? sensor;
}
