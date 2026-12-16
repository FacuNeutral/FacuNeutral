// Rebuild the requested path edging in the real scenario without changing its authored terrain.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../app/iagro/use-cases/canvas/data/scenarios.json", import.meta.url));
const db = JSON.parse(await readFile(file, "utf8"));
const scene = db.scenarios.find(s => s.id === "main-3");
const tile = 1.5, half = tile / 2, cells = scene.terrainCells ?? {};
const previous = scene.objects.filter(o => !o.id.startsWith("path-metal-"));
const type = (x, z) => cells[`${x},${z}`]?.type ?? scene.ground;
const bounds = scene.bounds;
const present = (x, z) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ && cells[`${x},${z}`]?.present !== false;
const edges = [];
for (let z = bounds.minZ; z <= bounds.maxZ; z++) for (let x = bounds.minX; x <= bounds.maxX; x++) {
   if (!present(x, z) || type(x, z) !== "stone") continue;
   for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const gx = x + dx, gz = z + dz, grass = cells[`${gx},${gz}`];
      if (!present(gx, gz) || type(gx, gz) !== "grass") continue;
      if (grass?.waterLevel !== undefined && (grass.height ?? 0) < grass.waterLevel) continue;
      const px = (x + dx / 2) * tile, pz = (z + dz / 2) * tile;
      // Orient the gate's swing toward grass, away from the walkway.
      const rotation = dx > 0 ? 90 : dx < 0 ? 270 : dz > 0 ? 0 : 180;
      const horizontal = dz !== 0;
      const occupied = previous.some(o => {
         if (o.object !== "enclosure" || o.rotation % 180 !== (horizontal ? 0 : 90)) return false;
         const normal = horizontal ? 2 : 0, tangent = horizontal ? 0 : 2;
         return Math.abs(o.position[normal] - (horizontal ? pz : px)) < 0.15
            && Math.abs(o.position[tangent] - (horizontal ? px : pz)) < tile * o.size + half - 0.01;
      });
      if (occupied) continue;
      edges.push({ id: `path-metal-${x}-${z}-${dx}-${dz}`, object: "enclosure", variant: "metal-fence",
         position: [px, 0, pz], rotation, size: 1, free: false, open: false });
   }
}

// Only submerged connected cells are lakes. Dry residual bank metadata and the southern coast are excluded.
const wet = new Set(Object.entries(cells).filter(([key, c]) => Number(key.split(",")[1]) < 8
   && c.waterLevel !== undefined && Math.min(...(c.surface ?? [c.height ?? 0])) < c.waterLevel - 0.01).map(([key]) => key));
const lakes = [];
while (wet.size) {
   const start = wet.values().next().value, queue = [start], lake = [];
   wet.delete(start);
   for (let i = 0; i < queue.length; i++) {
      const [x, z] = queue[i].split(",").map(Number); lake.push([x, z]);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
         const key = `${x + dx},${z + dz}`;
         if (wet.delete(key)) queue.push(key);
      }
   }
   lakes.push(lake);
}
for (const lake of lakes) {
   const cx = lake.reduce((s, p) => s + p[0], 0) / lake.length * tile;
   const cz = lake.reduce((s, p) => s + p[1], 0) / lake.length * tile;
   const ranked = edges.filter(e => e.variant !== "metal-gate").sort((a, b) =>
      Math.hypot(a.position[0] - cx, a.position[2] - cz) - Math.hypot(b.position[0] - cx, b.position[2] - cz));
   // Reserve two adjacent tiles for a full-size double gate, keeping its swing on the lawn side.
   let pair;
   for (const edge of ranked) {
      const tangent = edge.rotation % 180 === 0 ? 0 : 2, normal = tangent === 0 ? 2 : 0;
      const adjacent = edges.find(e => e !== edge && e.variant === "metal-fence" && e.rotation === edge.rotation
         && Math.abs(e.position[normal] - edge.position[normal]) < 0.01
         && Math.abs(Math.abs(e.position[tangent] - edge.position[tangent]) - tile) < 0.01);
      if (adjacent) { pair = [edge, adjacent]; break; }
   }
   if (!pair) throw new Error("No two-tile accessible path edge for a lake");
   const [gate, adjacent] = pair;
   gate.variant = "metal-gate";
   gate.position = gate.position.map((v, i) => (v + adjacent.position[i]) / 2);
   edges.splice(edges.indexOf(adjacent), 1);
}
scene.objects = [...previous, ...edges];
await writeFile(file, JSON.stringify(db, null, 2) + "\n");
console.log(`Placed ${edges.length - lakes.length} fence tiles and ${lakes.length} lake gates in ${scene.name}.`);
console.log(edges.filter(e => e.variant === "metal-gate").map(e => ({ id: e.id, position: e.position, rotation: e.rotation })));
