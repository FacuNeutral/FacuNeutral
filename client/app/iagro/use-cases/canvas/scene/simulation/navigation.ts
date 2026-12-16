import { isFree, projectPoint, type CollisionAccess, type CollisionWorld, type Point } from "./collisions";

export function clearSegment(a: Point, b: Point, radius: number, world: CollisionWorld, access?: CollisionAccess) {
   const count = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / .12));
   for (let i = 0; i <= count; i++) if (!isFree({ x: a.x + (b.x - a.x) * i / count, z: a.z + (b.z - a.z) * i / count }, radius, world, access)) return false;
   return true;
}

/** Eight-neighbor A* over simple colliders; route planning can anticipate an opening gate. */
export function findRoute(from: Point, destination: Point, radius: number, world: CollisionWorld, access: CollisionAccess = {}): Point[] {
   const target = projectPoint(destination, radius, world, access);
   if (clearSegment(from, target, radius, world, access)) return [target];
   const step = .4, { minX, maxX, minZ, maxZ } = world.bounds;
   const width = Math.ceil((maxX - minX) / step) + 1, depth = Math.ceil((maxZ - minZ) / step) + 1;
   const point = (key: number): Point => ({ x: minX + key % width * step, z: minZ + Math.floor(key / width) * step });
   const nearby = (p: Point) => {
      const x = Math.round((p.x - minX) / step), z = Math.round((p.z - minZ) / step);
      const candidates: number[] = [];
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
         if (x + dx < 0 || x + dx >= width || z + dz < 0 || z + dz >= depth) continue;
         const key = (z + dz) * width + x + dx;
         if (clearSegment(p, point(key), radius, world, access)) candidates.push(key);
      }
      return candidates.sort((a, b) => Math.hypot(point(a).x - p.x, point(a).z - p.z) - Math.hypot(point(b).x - p.x, point(b).z - p.z));
   };
   const start = nearby(from)[0], goals = new Set(nearby(target));
   if (start === undefined || !goals.size) return [];
   const open = new Set([start]), previous = new Map<number, number>(), cost = new Map([[start, 0]]), closed = new Set<number>();
   const free = new Map<number, boolean>();
   const score = (key: number) => (cost.get(key) ?? Infinity) + Math.hypot(point(key).x - target.x, point(key).z - target.z);
   while (open.size) {
      let key = -1, best = Infinity;
      for (const candidate of open) { const value = score(candidate); if (value < best) { best = value; key = candidate; } }
      if (goals.has(key)) {
         const route = [target, point(key)];
         while (previous.has(key)) { key = previous.get(key)!; route.push(point(key)); }
         route.push(from); route.reverse();
         const smooth: Point[] = [];
         for (let i = 0; i < route.length - 1;) {
            let next = route.length - 1;
            while (next > i + 1 && !clearSegment(route[i], route[next], radius, world, access)) next--;
            smooth.push(route[next]); i = next;
         }
         return smooth;
      }
      open.delete(key); closed.add(key);
      const x = key % width, z = Math.floor(key / width);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
         if ((!dx && !dz) || x + dx < 0 || x + dx >= width || z + dz < 0 || z + dz >= depth) continue;
         const next = key + dz * width + dx;
         if (closed.has(next)) continue;
         if (!free.has(next)) free.set(next, isFree(point(next), radius, world, access));
         if (!free.get(next) || !clearSegment(point(key), point(next), radius, world, access)) continue;
         const candidate = cost.get(key)! + Math.hypot(dx, dz) * step;
         if (candidate < (cost.get(next) ?? Infinity)) { cost.set(next, candidate); previous.set(next, key); open.add(next); }
      }
   }
   return [];
}
