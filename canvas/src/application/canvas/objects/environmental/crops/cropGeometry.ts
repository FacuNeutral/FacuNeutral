import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from "three";
import type { CropPlantVariant } from "./CropPlant.types";

interface Leaf {
   angle: number;
   height: number;
   reach: number;
   width: number;
   base: number;
   droop: number;
}

const TAU = Math.PI * 2;

function leaves(variant: CropPlantVariant): Leaf[] {
   const round = variant === "round-leaf";
   return (round
      ? [{ count: 5, height: 0.42, reach: 0.66, width: 0.31, base: 0.05, droop: 0.08 },
         { count: 5, height: 0.92, reach: 0.49, width: 0.30, base: 0.025, droop: 0 },
         { count: 3, height: 1.12, reach: 0.22, width: 0.25, base: 0, droop: 0 }]
      : [{ count: 5, height: 0.83, reach: 0.91, width: 0.18, base: 0.055, droop: 0.65 },
         { count: 4, height: 1.24, reach: 0.76, width: 0.19, base: 0.025, droop: 0.32 },
         { count: 3, height: 1.58, reach: 0.32, width: 0.18, base: 0, droop: 0 }]
   ).flatMap((ring, tier) => Array.from({ length: ring.count }, (_, i) => ({
      ...ring,
      angle: i * TAU / ring.count + tier * 1.07 + 0.24,
      height: ring.height * (1 + 0.08 * Math.sin(i * 4.1 + tier)),
      reach: ring.reach * (1 + 0.07 * Math.cos(i * 2.7)),
   })));
}

/** Closed polygonal leaf volumes; no alpha cards, textures, or smooth surfaces. */
export function buildCropGeometry(variant: CropPlantVariant): BufferGeometry {
   const round = variant === "round-leaf";
   const sides = round ? 6 : 4;
   const stations = round ? [0, 0.22, 0.48, 0.72, 0.9] : [0, 0.19, 0.4, 0.62, 0.82];
   const widths = round ? [0.09, 0.64, 1, 0.92, 0.53] : [0.14, 0.7, 1, 0.85, 0.43];
   const positions: number[] = [];
   const indices: number[] = [];

   for (const leaf of leaves(variant)) {
      const offset = positions.length / 3;
      const sin = Math.sin(leaf.angle);
      const cos = Math.cos(leaf.angle);
      const point = (t: number, lateral: number, depth: number) => {
         const outward = leaf.base + leaf.reach * Math.pow(t, round ? 1.1 : 1.65) + depth;
         const y = round ? leaf.height * t : leaf.height * (1.8 * t - 0.8 * t * t) - leaf.droop * Math.pow(t, 4);
         positions.push(cos * outward - sin * lateral, y, sin * outward + cos * lateral);
      };
      stations.forEach((t, ring) => {
         for (let side = 0; side < sides; side++) {
            const angle = side * TAU / sides;
            // Stagger round rings to keep their triangulation organic and irregular.
            const phase = round && ring % 2 ? 0.16 : 0;
            point(t, Math.sin(angle + phase) * leaf.width * widths[ring],
               Math.cos(angle + phase) * leaf.width * widths[ring] * (round ? 0.43 : 0.25));
         }
      });
      for (let ring = 0; ring < stations.length - 1; ring++) {
         for (let side = 0; side < sides; side++) {
            const a = offset + ring * sides + side;
            const b = offset + ring * sides + (side + 1) % sides;
            const c = a + sides;
            const d = b + sides;
            if ((ring + side) % 2) indices.push(a, c, d, a, d, b);
            else indices.push(a, c, b, b, c, d);
         }
      }
      // Cap both ends; the tapered tip is a single vertex, avoiding zero-area faces.
      for (let side = 1; side < sides - 1; side++) indices.push(offset, offset + side, offset + side + 1);
      const tip = positions.length / 3;
      point(1, 0, 0);
      const last = offset + (stations.length - 1) * sides;
      for (let side = 0; side < sides; side++) indices.push(last + side, tip, last + (side + 1) % sides);
   }

   const indexed = new BufferGeometry();
   indexed.setAttribute("position", new Float32BufferAttribute(positions, 3));
   indexed.setIndex(indices);
   const geometry = indexed.toNonIndexed();
   indexed.dispose();
   geometry.computeVertexNormals();
   const vertices = geometry.getAttribute("position");
   const colors: number[] = [];
   const deep = new Color("#315d22");
   const green = new Color("#71a52c");
   const lime = new Color("#c6df41");
   for (let face = 0; face < vertices.count; face += 3) {
      const y = (vertices.getY(face) + vertices.getY(face + 1) + vertices.getY(face + 2)) / 3;
      const t = Math.min(1, y / (round ? 1.12 : 1.58));
      const variation = Math.sin(face * 12.9898) * 0.065;
      const tone = Math.max(0, Math.min(1, t + variation));
      const color = tone < 0.55 ? deep.clone().lerp(green, tone / 0.55) : green.clone().lerp(lime, (tone - 0.55) / 0.45);
      for (let corner = 0; corner < 3; corner++) colors.push(color.r, color.g, color.b);
   }
   geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
   geometry.computeBoundingBox();
   geometry.computeBoundingSphere();
   geometry.name = `${variant}-plant-low-poly`;
   return geometry;
}

// Shared immutable resources, owned by the module rather than individual instances.
export const CROP_GEOMETRIES = {
   "round-leaf": buildCropGeometry("round-leaf"),
   "long-leaf": buildCropGeometry("long-leaf"),
};
export const CROP_MATERIAL = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.93, metalness: 0 });

/** Reusable factories for plain Three.js scenes; the returned root pivots at ground level. */
function createPlant(variant: CropPlantVariant): Group {
   const root = new Group();
   root.name = `${variant}-plant`;
   root.userData = { variant, source: "08-crops.png", units: "canvas-world-units" };
   const foliage = new Mesh(CROP_GEOMETRIES[variant], CROP_MATERIAL);
   foliage.name = "foliage";
   foliage.castShadow = true;
   foliage.receiveShadow = true;
   root.add(foliage);
   return root;
}

export const createRoundLeafPlant = () => createPlant("round-leaf");
export const createLongLeafPlant = () => createPlant("long-leaf");
