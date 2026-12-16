import { CylinderGeometry, ExtrudeGeometry, OctahedronGeometry, Shape, TorusGeometry } from "three";
import { PrimaryBuilder, type Point } from "../primaryGeometry";
import { TILE_SIZE } from "../../../scene/terrain/terrain.types";

/** One tile between post centers; the ground pivot and endpoints stay on the edge lattice. */
export const METAL_FENCE_SPAN = TILE_SIZE;
export const METAL_GATE_SPAN = TILE_SIZE * 2;
export const METAL_GATE_HINGE = METAL_GATE_SPAN / 2 - 0.12;

export function buildMetalEnclosure(gate: boolean) {
   const b = new PrimaryBuilder();
   const black = "#25262e", edge = "#373944";
   const half = (gate ? METAL_GATE_SPAN : METAL_FENCE_SPAN) / 2;
   const box = (name: string, size: Point, position: Point, color = black) => {
      const [w, h, d] = size, bevel = Math.min(0.005, w / 8, h / 8, d / 8);
      const s = new Shape();
      s.moveTo(-w / 2 + bevel, -h / 2 + bevel);
      s.lineTo(w / 2 - bevel, -h / 2 + bevel);
      s.lineTo(w / 2 - bevel, h / 2 - bevel);
      s.lineTo(-w / 2 + bevel, h / 2 - bevel); s.closePath();
      const g = new ExtrudeGeometry(s, { depth: d - 2 * bevel, bevelEnabled: true,
         bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1, curveSegments: 1 });
      g.translate(position[0], position[1], position[2] - d / 2 + bevel);
      b.add(name, g, color, 0.018);
   };
   for (const x of [-half, half]) {
      const name = x < 0 ? "start-post" : "end-post";
      box(`${name}-shaft`, gate ? [0.18, 1.78, 0.18] : [0.105, 0.64, 0.105], [x, gate ? 0.92 : 0.36, 0]);
      box(`${name}-foot`, gate ? [0.23, 0.085, 0.23] : [0.145, 0.065, 0.145], [x, gate ? 0.0425 : 0.0325, 0]);
      box(`${name}-collar`, gate ? [0.215, 0.045, 0.215] : [0.13, 0.032, 0.13], [x, gate ? 1.823 : 0.666, 0], edge);
      const cap = new CylinderGeometry(0, gate ? 0.15 : 0.095, gate ? 0.075 : 0.055, 4);
      cap.rotateY(Math.PI / 4); cap.translate(x, gate ? 1.883 : 0.7095, 0);
      b.add(`${name}-pyramid-cap`, cap, edge, 0.018);
   }
   if (gate) {
      // Two tall framed leaves follow the wooden double gate's proportions and side hinges.
      const leafWidth = 1.34;
      for (const side of [-1, 1]) {
         const prefix = side < 0 ? "metal-left" : "metal-right";
         const center = side * 0.695;
         for (const y of [0.29, 1.54]) box(`${prefix}-rail-${y}`, [leafWidth, 0.075, 0.075], [center, y, 0]);
         for (const x of [center - leafWidth / 2, center + leafWidth / 2])
            box(`${prefix}-stile-${x}`, [0.055, 1.5, 0.065], [x, 0.88, 0]);
         for (let i = 0; i < 6; i++) {
            const x = center - leafWidth / 2 + leafWidth * (i + 0.5) / 6;
            box(`${prefix}-bar-${i}`, [0.035, 1.6, 0.035], [x, 0.91, 0]);
            const tip = new OctahedronGeometry(1);
            tip.scale(0.045, 0.085, 0.033); tip.translate(x, 1.76, 0);
            b.add(`${prefix}-spear-${i}`, tip, edge, 0.018);
         }
         for (const y of [0.29, 1.54]) {
            const hinge = new CylinderGeometry(0.027, 0.027, 0.14, 8);
            hinge.translate(side * METAL_GATE_HINGE, y, 0.06);
            b.add(`fixed-hinge-${side}-${y}`, hinge, edge, 0.01);
            box(`${prefix}-hinge-strap-${y}`, [0.27, 0.065, 0.025], [side * 1.255, y, 0.048], edge);
         }
         box(`${prefix}-handle-plate`, [0.11, 0.16, 0.025], [side * 0.16, 0.95, 0.055], edge);
         const ring = new TorusGeometry(0.073, 0.015, 6, 12);
         ring.translate(side * 0.16, 0.87, 0.088);
         b.add(`${prefix}-ring-handle`, ring, edge, 0.018);
      }
      box("metal-left-latch", [0.15, 0.025, 0.03], [0, 1.04, 0.062], edge);
   } else {
   // Rails enter the shared tile posts.
   const width = METAL_FENCE_SPAN - 0.08;
   for (const y of [0.19, 0.55]) box(`leaf-rail-${y}`, [width, 0.046, 0.045], [0, y, 0]);
   for (let i = 0; i < 6; i++) {
      const x = -width / 2 + width * (i + 0.5) / 6;
      box(`leaf-bar-${i}`, [0.025, 0.545, 0.025], [x, 0.3525, 0]);
      const tip = new OctahedronGeometry(1);
      tip.scale(0.035, 0.064, 0.025); tip.translate(x, 0.645, 0);
      b.add(`leaf-spear-${i}`, tip, edge, 0.018);
   }
   }
   const model = b.finish(`enclosure-metal-${gate ? "gate" : "fence"}`,
      "assets/reference-render/objetcs/templetes/black-metal-fence.png");
   model.material.roughness = 0.48;
   model.material.metalness = 0.65;
   model.material.userData.textureGroup = "enclosure-metal";
   return model;
}
