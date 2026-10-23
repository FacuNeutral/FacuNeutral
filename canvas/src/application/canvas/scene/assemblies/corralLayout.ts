import type { Scenario, SceneObject } from "../../data/scenarioSchema";
import { defaultLitterZones } from "../terrain/penLitter";
import { tileHeight } from "../terrain/terrainHeight";
import { TILE_SIZE } from "../terrain/terrain.types";
import { CORRAL_WALL_HEIGHT } from "../../objects/primary/enclosure/enclosureModel";

export interface CorralLayout {
   id: string; x: number; z: number; width: number; depth: number; eave: number; floorY?: number;
   windows?: string[]; windowSides?: [string, number][]; members: string[]; control: [number, number, number];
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
      // Structural floors follow the interior terrain, never a raised exterior wall socket.
      const levels = component.map(([x, z]) => scene.terrainCells?.[`${x},${z}`]?.height ?? tileHeight(scene.relief ?? "flat", x, z, scene.seed ?? 1)).sort((a, b) => a - b);
      const floorY = levels[Math.floor(levels.length / 2)];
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
      // Choose two bays on each facade, leaving the gate and fan bay untouched.
      const alongX = gate ? boolAxis(gate.rotation) : right - left >= front - back;
      const windows: string[] = [];
      for (const edge of alongX ? [back, front] : [left, right]) {
         const candidates = members.filter(o => ["wall", "wall-window", "fence"].includes(o.variant ?? "fence")
            && boolAxis(o.rotation) === alongX
            && Math.abs(o.position[alongX ? 2 : 0] - edge) < .2 * o.size);
         const start = alongX ? left : back, end = alongX ? right : front;
         for (const fraction of [.25, .75]) {
            const target = start + (end - start) * fraction;
            const bay = candidates.filter(o => !windows.includes(o.id)).sort((a, b) => Math.abs(a.position[alongX ? 0 : 2] - target) - Math.abs(b.position[alongX ? 0 : 2] - target))[0];
            if (bay) windows.push(bay.id);
         }
      }
      const windowSides: [string, number][] = windows.map(id => {
         const bay = members.find(o => o.id === id)!;
         const angle = bay.rotation * Math.PI / 180;
         const outward = (bay.position[0] - centerX) * Math.sin(angle) + (bay.position[2] - centerZ) * Math.cos(angle);
         return [id, outward > 0 ? 1 : -1];
      });
      result.push({ windows, windowSides, id: `corral:${scene.id}:${minX},${minZ}`, x: (left + right) / 2, z: (back + front) / 2,
         width: right - left, depth: front - back, floorY,
         eave: Math.max(...members.map(o => o.position[1] + CORRAL_WALL_HEIGHT * o.size)),
         members: members.map(o => o.id), control: gate
            ? [gateAlongX ? centerX : gate.position[0], gate.position[1] + .55, gateAlongX ? gate.position[2] : centerZ]
            : [centerX, .55, front] });
   }
   return result;
}

function boolAxis(degrees: number) { return Math.abs(Math.cos(degrees * Math.PI / 180)) > .99; }

/** Level the structural floor for placement and procedural litter without rewriting authored terrain. */
export function corralGroundScene(scene: Scenario, layouts: CorralLayout[]): Scenario {
   if (!layouts.length) return scene;
   const terrainCells = { ...scene.terrainCells };
   for (const c of layouts) {
      const floorY = c.floorY ?? 0;
      for (let x = Math.ceil((c.x - c.width / 2) / TILE_SIZE); x < (c.x + c.width / 2) / TILE_SIZE; x++) {
         for (let z = Math.ceil((c.z - c.depth / 2) / TILE_SIZE); z < (c.z + c.depth / 2) / TILE_SIZE; z++) {
            const key = `${x},${z}`;
            terrainCells[key] = { ...terrainCells[key], height: floorY, surface: Array(25).fill(floorY), profile: "terrace" };
         }
      }
   }
   return { ...scene, terrainCells };
}
