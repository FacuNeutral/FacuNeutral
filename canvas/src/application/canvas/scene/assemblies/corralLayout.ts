import type { Scenario, SceneObject } from "../../data/scenarioSchema";
import { defaultLitterZones } from "../terrain/penLitter";
import { TILE_SIZE } from "../terrain/terrain.types";
import { CORRAL_WALL_HEIGHT } from "../../objects/primary/enclosure/enclosureModel";

export interface CorralLayout {
   id: string; x: number; z: number; width: number; depth: number; eave: number;
   members: string[]; control: [number, number, number];
}

/** Derive structures from connected authored pen floors, independently of litter visibility. */
export function corralLayouts(scene: Scenario, objects: SceneObject[]): CorralLayout[] {
   const cells = new Set(Object.keys(defaultLitterZones(scene)));
   const result: CorralLayout[] = [];
   while (cells.size) {
      const first = cells.values().next().value!;
      const queue = [first], component: number[][] = [];
      cells.delete(first);
      for (let index = 0; index < queue.length; index++) {
         const [x, z] = queue[index].split(",").map(Number);
         component.push([x, z]);
         for (const key of [`${x + 1},${z}`, `${x - 1},${z}`, `${x},${z + 1}`, `${x},${z - 1}`]) {
            if (cells.delete(key)) queue.push(key);
         }
      }
      const minX = Math.min(...component.map(p => p[0])), maxX = Math.max(...component.map(p => p[0]));
      const minZ = Math.min(...component.map(p => p[1])), maxZ = Math.max(...component.map(p => p[1]));
      // An irregular straw patch is not a rectangular building footprint.
      if (component.length !== (maxX - minX + 1) * (maxZ - minZ + 1)) continue;
      const left = (minX - .5) * TILE_SIZE, right = (maxX + .5) * TILE_SIZE;
      const back = (minZ - .5) * TILE_SIZE, front = (maxZ + .5) * TILE_SIZE;
      const members = objects.filter(o => {
         if (o.object !== "enclosure" || o.variant?.startsWith("metal") || o.variant === "wall-brick-broken") return false;
         const [x, , z] = o.position, half = 1.5 * o.size, tolerance = .16 * o.size;
         const alongX = Math.abs(Math.cos(o.rotation * Math.PI / 180)) > .99;
         return alongX
            ? (Math.abs(z - back) < tolerance || Math.abs(z - front) < tolerance) && x + half > left + tolerance && x - half < right - tolerance
            : (Math.abs(x - left) < tolerance || Math.abs(x - right) < tolerance) && z + half > back + tolerance && z - half < front - tolerance;
      });
      if (members.length < 4) continue;
      const gate = members.find(o => o.variant === "double-gate" || o.variant === "gate");
      const centerX = (left + right) / 2, centerZ = (back + front) / 2;
      const gateAlongX = gate && Math.abs(Math.cos(gate.rotation * Math.PI / 180)) > .99;
      result.push({ id: `corral:${scene.id}:${minX},${minZ}`, x: (left + right) / 2, z: (back + front) / 2,
         width: right - left, depth: front - back,
         eave: Math.max(...members.map(o => o.position[1] + CORRAL_WALL_HEIGHT * o.size)),
         members: members.map(o => o.id), control: gate
            ? [gateAlongX ? centerX : gate.position[0], gate.position[1] + .55, gateAlongX ? gate.position[2] : centerZ]
            : [centerX, .55, front] });
   }
   return result;
}
