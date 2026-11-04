import type { SceneObject } from "../../data/scenarioSchema";
import { sandboxDimensions } from "../config/sandboxSizing";
import type { Collider, CollisionWorld, RestArea } from "./collisions";

/** Only the non-metal pen/garden perimeter defines the functional simulation area. */
export function buildCollisionWorld(objects: SceneObject[]): CollisionWorld | undefined {
   const fences = objects.filter(o => o.object === "enclosure" && !o.variant?.startsWith("metal") && o.variant !== "wall-brick-broken");
   if (fences.length < 4) return;
   const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
   for (const o of fences) {
      const alongX = o.rotation % 180 === 0, half = 1.5 * o.size;
      bounds.minX = Math.min(bounds.minX, o.position[0] - (alongX ? half : 0));
      bounds.maxX = Math.max(bounds.maxX, o.position[0] + (alongX ? half : 0));
      bounds.minZ = Math.min(bounds.minZ, o.position[2] - (alongX ? 0 : half));
      bounds.maxZ = Math.max(bounds.maxZ, o.position[2] + (alongX ? 0 : half));
   }
   const colliders: Collider[] = [], gates: Collider[] = [];
   const solid = new Set(["rock", "supply-system", "crop-cover", "bags-chest", "chicken-cage", "feathers-bag", "rack", "straw-stack", "fan"]);
   for (const o of objects) {
      const [x, y, z] = o.position;
      const gate = o.object === "enclosure" && o.variant?.includes("gate");
      if (!gate && (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ)) continue;
      const enclosure = fences.includes(o) || gate;
      if (!enclosure && !solid.has(o.object)) continue;
      const d = sandboxDimensions(o), yaw = o.rotation * Math.PI / 180;
      const base = { id: o.id, x, z, y, yaw, halfX: enclosure ? 1.5 * o.size : d.width * o.size / 2,
         halfZ: enclosure ? .12 * o.size : d.depth * o.size / 2, height: enclosure ? 1 : d.height * o.size };
      if (gate) gates.push({ ...base, kind: "gate" });
      if (!gate || !o.open) colliders.push({ ...base, kind: gate ? "gate" : "solid" });
      if (enclosure && o.variant?.includes("corner")) colliders.push({ ...base, id: o.id + ":return", yaw: yaw + Math.PI / 2 });
   }
   // Connected beds form one resting area. Their individual footprints are never obstacles.
   const beds = objects.filter(o => o.object === "nesting-box" && o.position[0] >= bounds.minX && o.position[0] <= bounds.maxX && o.position[2] >= bounds.minZ && o.position[2] <= bounds.maxZ);
   const pending = new Set(beds), restAreas: RestArea[] = [];
   while (pending.size) {
      const group = [pending.values().next().value!]; pending.delete(group[0]);
      for (let i = 0; i < group.length; i++) for (const other of pending) {
         if (Math.hypot(other.position[0] - group[i].position[0], other.position[2] - group[i].position[2]) < Math.max(other.size, group[i].size) * 1.1) { group.push(other); pending.delete(other); }
      }
      const footprints = group.map(o => {
         const d = sandboxDimensions(o), angle = o.rotation * Math.PI / 180;
         const hx = (Math.abs(Math.cos(angle)) * d.width + Math.abs(Math.sin(angle)) * d.depth) * o.size / 2;
         const hz = (Math.abs(Math.sin(angle)) * d.width + Math.abs(Math.cos(angle)) * d.depth) * o.size / 2;
         return { o, hx, hz, height: d.height * o.size };
      });
      const left = Math.min(...footprints.map(b => b.o.position[0] - b.hx)), right = Math.max(...footprints.map(b => b.o.position[0] + b.hx));
      const back = Math.min(...footprints.map(b => b.o.position[2] - b.hz)), front = Math.max(...footprints.map(b => b.o.position[2] + b.hz));
      const collider: Collider = { id: `rest:${group.map(o => o.id).sort()[0]}`, kind: "rest", x: (left + right) / 2, z: (back + front) / 2, yaw: 0, halfX: (right - left) / 2, halfZ: (front - back) / 2, y: Math.min(...group.map(o => o.position[1])), height: Math.max(...footprints.map(b => b.height)) + .3 };
      const gate = [...gates].sort((a, b) => Math.hypot(a.x - collider.x, a.z - collider.z) - Math.hypot(b.x - collider.x, b.z - collider.z))[0];
      restAreas.push({ collider, gateId: gate?.id, beds: footprints.map(({ o, height }) => ({ id: o.id, x: o.position[0], z: o.position[2], y: o.position[1] + height * .65 })) });
      colliders.push(collider);
   }
   return { bounds, colliders, restAreas, gates };
}
