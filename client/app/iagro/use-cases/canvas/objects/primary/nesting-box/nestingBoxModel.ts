import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry, SphereGeometry } from "three";
import { PrimaryBuilder, createPrimaryModel, seededNoise } from "../primaryGeometry";

export type NestingBoxVariant = "soil" | "straw" | "eggs";

function buildNestingBox(variant: NestingBoxVariant) {
   const b = new PrimaryBuilder();
   b.box("floor", [0.5, 0.018, 0.5], [0, 0.009, 0], "#9c4814");
   for (const side of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
         const y = 0.037 + row * 0.043;
         b.box(`wall-x-${side}-${row}`, [0.024, 0.041, 0.5], [side * 0.238, y, 0], row === 2 ? "#ed7b1d" : "#cf6011");
         b.box(`wall-z-${side}-${row}`, [0.5, 0.041, 0.024], [0, y, side * 0.238], row === 2 ? "#eb791c" : "#da6915");
      }
      for (const depth of [-1, 1]) {
         b.box(`post-${side}-${depth}`, [0.047, 0.18, 0.047], [side * 0.238, 0.09, depth * 0.238], "#de701b");
         b.box(`post-cap-${side}-${depth}`, [0.05, 0.009, 0.05], [side * 0.238, 0.1755, depth * 0.238], "#f48b2b");
         for (const y of [0.045, 0.115]) {
            for (const axis of ["x", "z"]) {
               const bolt = new CylinderGeometry(0.008, 0.008, 0.005, 8);
               if (axis === "x") { bolt.rotateZ(Math.PI / 2); bolt.translate(side * 0.264, y, depth * 0.238); }
               else { bolt.rotateX(Math.PI / 2); bolt.translate(side * 0.238, y, depth * 0.264); }
               b.add(`bolt-${axis}-${side}-${depth}-${y}`, bolt, "#686d69", 0.02);
            }
         }
      }
   }
   b.box("soil-bed", [0.451, 0.05, 0.451], [0, 0.043, 0], "#814726");
   for (let i = 0; i < 55; i++) {
      const clod = new IcosahedronGeometry(0.018 + seededNoise(i + 4) * 0.012, 0);
      clod.scale(1, 0.5, 1);
      clod.translate((seededNoise(i * 3 + 7) - 0.5) * 0.42, 0.066, (seededNoise(i * 7 + 16) - 0.5) * 0.42);
      b.add(`soil-clod-${i}`, clod, i % 3 ? "#97572f" : "#6c3d23", 0.1);
   }

   if (variant !== "soil") {
      // Continuous bowl wall with a visible shallow central depression, never a filled torus.
      const rings = [[0, 0.076], [0.075, 0.076], [0.112, 0.095], [0.145, 0.139], [0.178, 0.144], [0.203, 0.09]];
      const positions: number[] = [];
      const sides = 24;
      for (let ring = 0; ring < rings.length - 1; ring++) {
         for (let i = 0; i < sides; i++) {
            const point = (r: number, n: number) => {
               const angle = n * Math.PI * 2 / sides;
               return [Math.cos(angle) * rings[r][0], rings[r][1], Math.sin(angle) * rings[r][0]];
            };
            const a = point(ring, i), c = point(ring + 1, i + 1), d = point(ring + 1, i);
            // The central ring collapses to one point: emit only one triangle there.
            if (ring === 0) positions.push(...a, ...c, ...d);
            else positions.push(...a, ...point(ring, i + 1), ...c, ...a, ...c, ...d);
         }
      }
      const bowl = new BufferGeometry();
      bowl.setAttribute("position", new Float32BufferAttribute(positions, 3));
      b.add("straw-bowl", bowl, "#cb9023", 0.09);
      for (let ring = 0; ring < 5; ring++) {
         const radius = 0.091 + ring * 0.024;
         const y = [0.084, 0.112, 0.139, 0.146, 0.121][ring];
         for (let i = 0; i < 34; i++) {
            const angle = i * Math.PI * 2 / 34 + ring * 0.43;
            const random = seededNoise(i * 13 + ring * 73);
            const straw = new OctahedronGeometry(1, 0);
            straw.scale(0.043 + random * 0.025, 0.0035, 0.013);
            straw.rotateY(-angle + Math.PI / 2 + (random - 0.5) * 0.5);
            straw.translate(Math.cos(angle) * radius, y + (random - 0.5) * 0.009, Math.sin(angle) * radius);
            b.add(`straw-${ring}-${i}`, straw, ["#f6c546", "#ffd965", "#e5a62a"][i % 3]);
         }
      }
      for (let i = 0; i < 15; i++) {
         const angle = i * 2.4;
         b.box(`bedding-${i}`, [0.06, 0.004, 0.008], [Math.cos(angle) * 0.05, 0.08, Math.sin(angle) * 0.05], "#edb53c", [0, angle, 0]);
      }
   }
   if (variant === "eggs") {
      [[-0.029, 0.02], [0.029, 0.015], [0, -0.03]].forEach(([x, z], i) => {
         const egg = new SphereGeometry(1, 8, 6);
         const p = egg.getAttribute("position");
         for (let v = 0; v < p.count; v++) {
            const y = p.getY(v);
            const taper = 0.92 - y * 0.16;
            p.setXYZ(v, p.getX(v) * taper * 0.024, y * 0.0325, p.getZ(v) * taper * 0.024);
         }
         egg.rotateZ(i === 0 ? 0.2 : -0.15);
         egg.computeBoundingBox();
         egg.translate(x, 0.082 - egg.boundingBox!.min.y, z);
         b.add(`egg-${i}`, egg, "#fff1d1", 0.03);
      });
   }
   return b.finish(`nesting-box-${variant}`, "assets/reference-render/objetcs/templetes/04-wooden-box-variants.png");
}

export const NESTING_BOX_MODELS = { soil: buildNestingBox("soil"), straw: buildNestingBox("straw"), eggs: buildNestingBox("eggs") };
export const createNestingBoxModel = (variant: NestingBoxVariant = "soil") => createPrimaryModel(NESTING_BOX_MODELS[variant]);
