import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { assembleEnvironmentModel, createEnvironmentModel, paintFacets } from "../../../shared/environmentModel";

export type RockVariant = "plain" | "moss";
type Face = { vertices: Vector3[]; exterior: boolean };

/** Repeatable object-space variation; no runtime randomness or textures. */
const noise = (n: number) => {
   const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
   return value - Math.floor(value);
};

// One tall rear rock and two lower foreground rocks, as in the references.
const BOULDERS = [
   { position: [0, 0, -0.29], size: [1.43, 1.92, 1.15], seed: 13, cells: 28 },
   { position: [-0.78, 0, 0.49], size: [1.03, 0.95, 0.88], seed: 47, cells: 16 },
   { position: [0.80, 0, 0.57], size: [0.98, 0.84, 0.84], seed: 91, cells: 14 },
] as const;

/** Clip a closed convex polyhedron, preserving exterior vs fracture faces. */
function clip(faces: Face[], normal: Vector3, distance: number): Face[] {
   const result: Face[] = [];
   const rim: Vector3[] = [];
   for (const face of faces) {
      const polygon: Vector3[] = [];
      face.vertices.forEach((a, i) => {
         const b = face.vertices[(i + 1) % face.vertices.length];
         const da = normal.dot(a) - distance;
         const db = normal.dot(b) - distance;
         if (da <= 1e-7) polygon.push(a);
         if ((da < -1e-7 && db > 1e-7) || (da > 1e-7 && db < -1e-7)) {
            const intersection = a.clone().lerp(b, da / (da - db));
            polygon.push(intersection);
            if (!rim.some((point) => point.distanceToSquared(intersection) < 1e-12)) rim.push(intersection);
         }
      });
      if (polygon.length >= 3) result.push({ vertices: polygon, exterior: face.exterior });
   }
   if (rim.length >= 3) {
      const center = rim.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(rim.length);
      const u = new Vector3().crossVectors(normal, Math.abs(normal.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).normalize();
      const v = new Vector3().crossVectors(normal, u);
      rim.sort((a, b) => {
         const pa = a.clone().sub(center), pb = b.clone().sub(center);
         return Math.atan2(pa.dot(v), pa.dot(u)) - Math.atan2(pb.dot(v), pb.dot(u));
      });
      result.push({ vertices: rim, exterior: false });
   }
   return result;
}

function hull(seed: number): Face[] {
   const points: Vector3[] = [];
   const rings = [{ y: 0, r: 0.53 }, { y: 0.29, r: 0.55 }, { y: 0.72, r: 0.43 }, { y: 0.91, r: 0.30 }];
   rings.forEach(({ y, r }, ring) => {
      for (let side = 0; side < 7; side++) {
         const angle = side * Math.PI * 2 / 7 + 0.12 * ring;
         const radius = r * (0.87 + noise(seed + side * 7 + ring * 31) * 0.23);
         points.push(new Vector3(Math.cos(angle) * radius - y * 0.08,
            ring === 0 ? 0 : y + (noise(seed + side * 19 + ring) - 0.5) * 0.08,
            Math.sin(angle) * radius));
      }
   });
   points.push(new Vector3(-0.16, 0.97, -0.08));
   const geometry = new ConvexGeometry(points);
   const p = geometry.getAttribute("position");
   const faces: Face[] = [];
   for (let i = 0; i < p.count; i += 3) faces.push({ exterior: true,
      vertices: [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(p, i + j)) });
   geometry.dispose();
   return faces;
}

const stonePositions: number[] = [], stoneColors: number[] = [];
const mossPositions: number[] = [], mossColors: number[] = [];
const tufts: BufferGeometry[] = [];

function triangle(a: Vector3, b: Vector3, c: Vector3, color: Color, moss = false) {
   const positions = moss ? mossPositions : stonePositions;
   const colors = moss ? mossColors : stoneColors;
   for (const point of [a, b, c]) {
      positions.push(point.x, point.y, point.z);
      // A soft earth stain anchors the stone without adding a painted ground disc.
      const tint = moss ? color : color.clone().lerp(new Color("#69664e"), Math.exp(-Math.max(0, point.y) * 9) * 0.38);
      colors.push(tint.r, tint.g, tint.b);
   }
}

/** Thin irregular moss patches stay on the actual rock surface, including ledges. */
function mossPatch(a: Vector3, b: Vector3, c: Vector3, normal: Vector3, seed: number, height: number, depth = 0) {
   if (depth < 2 && Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) > 0.20) {
      const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
      [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]].forEach(([p, q, r], i) => mossPatch(p, q, r, normal, seed + i * 17, height, depth + 1));
      return;
   }
   const center = a.clone().add(b).add(c).divideScalar(3);
   const patch = Math.sin(center.x * 11 + center.z * 7) + Math.cos(center.z * 13 - center.y * 8);
   if (center.y < height * 0.18 || normal.y < -0.05 || normal.y * 1.6 + patch * 0.65 < 0.42) return;
   const color = new Color("#4b6016").lerp(new Color("#96a52c"), noise(seed) * 0.72 + Math.max(0, normal.y) * 0.20);
   const offset = normal.clone().multiplyScalar(0.008);
   triangle(a.clone().add(offset), b.clone().add(offset), c.clone().add(offset), color, true);
   // Small angular cushion clumps are embedded in their patch.
   if (normal.y > 0.15 && noise(seed + 61) > 0.92 && center.distanceTo(a) > 0.024) {
      const tuft = new IcosahedronGeometry(0.032 + noise(seed + 3) * 0.026, 0);
      tuft.scale(1.25, 0.55, 0.9);
      tuft.translate(center.x + offset.x, center.y + offset.y, center.z + offset.z);
      tufts.push(paintFacets(tuft, "#526d18", 0.12, "#87952b"));
   }
}

for (const { position, size, seed, cells } of BOULDERS) {
   const shell = hull(seed);
   // Stratified sites keep fracture polygons broad and avoid tiny noisy shards.
   const sites = Array.from({ length: cells }, (_, i) => new Vector3(
      (noise(seed + i * 17) - 0.5) * 0.88,
      (Math.floor(i / 7) + 0.25 + noise(seed + i * 23) * 0.5) / Math.ceil(cells / 7),
      (noise(seed + i * 37) - 0.5) * 0.85));
   for (const [index, site] of sites.entries()) {
      let faces = shell;
      for (const other of sites) {
         if (site === other) continue;
         const normal = other.clone().sub(site);
         faces = clip(faces, normal, (other.lengthSq() - site.lengthSq()) / 2);
         if (!faces.length) break;
      }
      const unique = faces.flatMap((face) => face.vertices);
      if (!unique.length) continue;
      const center = unique.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(unique.length);
      for (const face of faces) {
         const vertices = face.vertices.map((point) => {
            const p = point.clone().sub(center).multiplyScalar(0.9985).add(center);
            if (point.y < 1e-6) p.y = 0;
            return p.multiply(new Vector3(...size)).add(new Vector3(...position));
         });
         const normal = new Vector3().crossVectors(vertices[1].clone().sub(vertices[0]), vertices[2].clone().sub(vertices[0])).normalize();
         const color = new Color(face.exterior ? "#999989" : "#797969");
         if (face.exterior) color.lerp(new Color("#c1bba5"), Math.max(0, normal.y) * 0.52);
         color.multiplyScalar(0.96 + noise(seed + index * 13) * 0.08);
         for (let i = 1; i < vertices.length - 1; i++) {
            triangle(vertices[0], vertices[i], vertices[i + 1], color);
            if (face.exterior) mossPatch(vertices[0], vertices[i], vertices[i + 1], normal, seed + index * 71 + i * 13, size[1]);
         }
      }
   }
}

function geometry(positions: number[], colors: number[]) {
   const result = new BufferGeometry();
   result.setAttribute("position", new Float32BufferAttribute(positions, 3));
   result.setAttribute("color", new Float32BufferAttribute(colors, 3));
   result.computeVertexNormals();
   return result;
}

export const ROCK_MODEL = assembleEnvironmentModel("rock", [geometry(stonePositions, stoneColors)]);
export const ROCK_MODELS = { plain: ROCK_MODEL,
   moss: assembleEnvironmentModel("rock-moss", [ROCK_MODEL.geometry.clone(), geometry(mossPositions, mossColors), ...tufts]) };
ROCK_MODELS.plain.source = "output/imagegen/environment-elements/rock-cluster.png";
ROCK_MODELS.moss.source = "output/imagegen/environment-elements/rock-cluster-moss.png";
export const createRockModel = (variant: RockVariant = "plain") => createEnvironmentModel(ROCK_MODELS[variant]);
