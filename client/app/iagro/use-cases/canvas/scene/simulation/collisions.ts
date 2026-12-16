export interface Point { x: number; z: number }
export interface Collider extends Point { id: string; yaw: number; halfX: number; halfZ: number; y: number; height: number; kind?: "solid" | "rest" | "gate" }
export interface Bed extends Point { id: string; y: number }
export interface RestArea { collider: Collider; beds: Bed[]; gateId?: string }
export interface CollisionWorld { bounds: { minX: number; maxX: number; minZ: number; maxZ: number }; colliders: Collider[]; restAreas?: RestArea[]; gates?: Collider[] }
export interface CollisionAccess { rest?: boolean; exiting?: ReadonlySet<string>; gates?: boolean }

export function containsPoint(box: Collider, point: Point, margin = 0) {
   const c = Math.cos(box.yaw), s = Math.sin(box.yaw), dx = point.x - box.x, dz = point.z - box.z;
   return Math.abs(dx * c - dz * s) < box.halfX + margin && Math.abs(dx * s + dz * c) < box.halfZ + margin;
}
function allowed(box: Collider, access?: CollisionAccess) {
   return box.kind === "rest" && (access?.rest || access?.exiting?.has(box.id)) || box.kind === "gate" && access?.gates;
}

/** Circle against simple oriented boxes. Conservative corners keep wings clear of props. */
export function projectPoint(point: Point, radius: number, world: CollisionWorld, access?: CollisionAccess): Point {
   let { x, z } = point;
   for (let pass = 0; pass < 8; pass++) {
      const previousX = x, previousZ = z;
      for (const box of world.colliders) {
         if (allowed(box, access)) continue;
         const c = Math.cos(box.yaw), s = Math.sin(box.yaw), dx = x - box.x, dz = z - box.z;
         let lx = dx * c - dz * s, lz = dx * s + dz * c;
         const hx = box.halfX + radius, hz = box.halfZ + radius;
         if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
         if (hx - Math.abs(lx) < hz - Math.abs(lz)) lx = (lx < 0 ? -1 : 1) * (hx + .001);
         else lz = (lz < 0 ? -1 : 1) * (hz + .001);
         x = box.x + lx * c + lz * s; z = box.z - lx * s + lz * c;
      }
      x = Math.max(world.bounds.minX + radius, Math.min(world.bounds.maxX - radius, x));
      z = Math.max(world.bounds.minZ + radius, Math.min(world.bounds.maxZ - radius, z));
      // A converged projection is unchanged by further passes. Route searches
      // query mostly free points, so avoid seven redundant obstacle scans.
      if (x === previousX && z === previousZ) break;
   }
   return { x, z };
}

export function isFree(p: Point, radius: number, world: CollisionWorld, access?: CollisionAccess) {
   const projected = projectPoint(p, radius, world, access);
   return Math.hypot(projected.x - p.x, projected.z - p.z) < .0001;
}

/** Bounded substeps prevent tunneling even across thin walls or after a delayed frame. */
export function movePoint(from: Point, to: Point, radius: number, world: CollisionWorld, access?: CollisionAccess) {
   const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / .06));
   let point = projectPoint(from, radius, world, access), blocked = false;
   const dx = (to.x - from.x) / steps, dz = (to.z - from.z) / steps;
   for (let step = 0; step < steps; step++) {
      const next = { x: point.x + dx, z: point.z + dz }, result = projectPoint(next, radius, world, access);
      blocked ||= Math.hypot(result.x - next.x, result.z - next.z) > .0001;
      point = isFree(result, radius, world, access) ? result : point;
   }
   return { ...point, blocked };
}
