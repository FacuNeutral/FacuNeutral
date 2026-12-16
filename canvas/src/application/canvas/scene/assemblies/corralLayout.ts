import { MathUtils, Vector3 } from "three";
import type { Scenario, SceneObject } from "../../data/scenarioSchema";
import { defaultLitterZones } from "../terrain/penLitter";
import { tileHeight } from "../terrain/terrainHeight";
import { TILE_SIZE } from "../terrain/terrain.types";
import { CORRAL_WALL_HEIGHT } from "../../objects/primary/enclosure/enclosureModel";

export interface CorralSection { coordinate: number; span: number; axis: 0 | 2 }
export interface CorralLayout {
   id: string; x: number; z: number; width: number; depth: number; eave: number; floorY?: number;
   sections?: [string, CorralSection[]][];
   windows?: string[]; windowSides?: [string, number][]; members: string[]; control: [number, number, number];
}

/** Test live world coordinates against the same footprints used by corral shelters. */
export function insideCorral(x: number, z: number, corrals: readonly Pick<CorralLayout, "x" | "z" | "width" | "depth">[]) {
   return corrals.some(c => Math.abs(x - c.x) <= c.width / 2 && Math.abs(z - c.z) <= c.depth / 2);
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
      const sections = new Map<string, CorralSection[]>();
      for (const edge of alongX ? [back, front] : [left, right]) {
         const candidates = members.filter(o => ["wall", "wall-window", "fence"].includes(o.variant ?? "fence")
            && boolAxis(o.rotation) === alongX
            && Math.abs(o.position[alongX ? 2 : 0] - edge) < .2 * o.size);
         const start = alongX ? left : back, end = alongX ? right : front;
         const openings: { bay: SceneObject; center: number }[] = [];
         const divider = members.find(o => ["gate", "double-gate", "wall-fan"].includes(o.variant ?? "")
            && boolAxis(o.rotation) === alongX
            && Math.abs(o.position[alongX ? 2 : 0] - edge) < .2 * o.size);
         const middle = divider?.position[alongX ? 0 : 2] ?? (start + end) / 2;
         const halfDivider = divider ? 1.5 * divider.size : 0;
         // Center each opening in the usable wall beside the door/fan, including off-center entrances.
         for (const target of [(start + middle - halfDivider) / 2, (middle + halfDivider + end) / 2]) {
            const bay = candidates.filter(o => !windows.includes(o.id)).sort((a, b) => Math.abs(a.position[alongX ? 0 : 2] - target) - Math.abs(b.position[alongX ? 0 : 2] - target))[0];
            if (bay) { windows.push(bay.id); openings.push({ bay, center: target }); }
         }
         // Place openings at the exact facade quarters and fill the remaining wall continuously.
         // These are render spans only: authored objects, identifiers and editor history stay intact.
         const axis = (alongX ? 0 : 2) as 0 | 2;
         const facade = members.filter(o => boolAxis(o.rotation) === alongX && Math.abs(o.position[alongX ? 2 : 0] - edge) < .2 * o.size);
         const fixed = facade.filter(o => !candidates.includes(o)).map(bay => ({ bay, center: bay.position[axis] }));
         const reserved = [...openings, ...fixed].sort((a, b) => a.center - b.center);
         // Leave unusual custom layouts alone if a quarter opening would intersect an existing fixture.
         if (reserved.some((r, i) => r.center - 1.5 * r.bay.size < start - .01 || r.center + 1.5 * r.bay.size > end + .01 || (i > 0 && r.center - 1.5 * r.bay.size < reserved[i - 1].center + 1.5 * reserved[i - 1].bay.size - .01))) continue;
         const solids = candidates.filter(o => !windows.includes(o.id));
         if (!solids.length) continue;
         for (const bay of candidates) sections.set(bay.id, []);
         for (const { bay, center } of openings) sections.set(bay.id, [{ coordinate: center, span: 3 * bay.size, axis }]);
         let cursor = start;
         for (const r of [...reserved, { bay: { size: 0 } as SceneObject, center: end }]) {
            const stop = r.center - 1.5 * r.bay.size;
            if (stop - cursor > .01) {
               const coordinate = (cursor + stop) / 2;
               const owner = solids.slice().sort((a, b) => Math.abs(a.position[axis] - coordinate) - Math.abs(b.position[axis] - coordinate))[0];
               sections.get(owner.id)!.push({ coordinate, span: stop - cursor, axis });
            }
            cursor = r.center + 1.5 * r.bay.size;
         }
      }
      const windowSides: [string, number][] = windows.map(id => {
         const bay = members.find(o => o.id === id)!;
         const angle = bay.rotation * Math.PI / 180;
         const outward = (bay.position[0] - centerX) * Math.sin(angle) + (bay.position[2] - centerZ) * Math.cos(angle);
         return [id, outward > 0 ? 1 : -1];
      });
      result.push({ sections: [...sections], windows, windowSides, id: `corral:${scene.id}:${minX},${minZ}`, x: (left + right) / 2, z: (back + front) / 2,
         width: right - left, depth: front - back, floorY,
         eave: Math.max(...members.map(o => o.position[1] + CORRAL_WALL_HEIGHT * o.size)),
         members: members.map(o => o.id), control: gate
            ? [gateAlongX ? centerX : gate.position[0], gate.position[1] + .55, gateAlongX ? gate.position[2] : centerZ]
            : [centerX, .55, front] });
   }
   return result;
}

function boolAxis(degrees: number) { return Math.abs(Math.cos(degrees * Math.PI / 180)) > .99; }

export function corralWiringLayout(corral: CorralLayout, objects: SceneObject[]) {
   const windows = new Set(corral.windows);
   const bays = objects.filter(object => windows.has(object.id));
   const fan = objects.find(object => object.variant === "wall-fan" && corral.members.includes(object.id));
   const facing = (object: SceneObject) => {
      const angle = MathUtils.degToRad(object.rotation);
      const normal = new Vector3(Math.sin(angle), 0, Math.cos(angle));
      const towardCenter = new Vector3(corral.x - object.position[0], 0, corral.z - object.position[2]);
      return normal.dot(towardCenter) < 0 ? normal.negate() : normal;
   };
   // The fan marks the fixed facade. The entrance facade is the cutaway.
   const gate = objects.find(object => corral.members.includes(object.id) && (object.variant === "gate" || object.variant === "double-gate"));
   const gateNormal = gate && facing(gate);
   const fanNormal = fan && facing(fan);
   const wall = bays.find(bay => fanNormal && facing(bay).dot(fanNormal) > .99)
      ?? bays.find(bay => gateNormal && facing(bay).dot(gateNormal) < -.99)
      ?? bays[0] ?? fan;
   if (!wall) return undefined;
   const normal = facing(wall);
   const rotation = Math.atan2(normal.x, normal.z);
   const tangent = new Vector3(normal.z, 0, -normal.x);
   const span = Math.abs(tangent.x) > .99 ? corral.width : corral.depth;
   const middle = new Vector3(corral.x, corral.eave - 1.34, corral.z);
   const wallPosition = new Vector3(...wall.position);
   middle.addScaledVector(normal, wallPosition.sub(middle).dot(normal) + .20);
   const accessPoint = middle.addScaledVector(tangent, span * .12).toArray();
   return {
      accessPoint, rotation,
      windows: new Set(bays.filter(bay => facing(bay).dot(normal) > .99).map(bay => bay.id)),
      fan: fanNormal && fanNormal.dot(normal) > .99 ? fan : undefined,
   };
}

export type CorralWiringLayout = NonNullable<ReturnType<typeof corralWiringLayout>>;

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
