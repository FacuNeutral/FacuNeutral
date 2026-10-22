import { CylinderGeometry, IcosahedronGeometry, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { PrimaryBuilder, createPrimaryModel, seededNoise, type Point } from "../primaryGeometry";

export type HouseVariant = "white-slate" | "brick-terracotta";

function buildHouse(variant: HouseVariant) {
   const b = new PrimaryBuilder();
   const white = variant === "white-slate";
   const brick = white ? ["#e8dfcb", "#efe7d8", "#ddd5c4"] : ["#cf5c2c", "#e37235", "#bf5025"];
   const tiles = white ? ["#414c57", "#505b65", "#667078", "#566069"] : ["#cb5323", "#e56c2c", "#b94921", "#da5c22"];
   const floor = 0.07, eave = 2.62, ridge = 3.92;
   b.box("grass-plinth", [4.35, floor, 4.05], [0, floor / 2, 0], "#95a628");
   b.box("mortar-core", [3.8, 2.55, 3.5], [0, floor + 2.55 / 2, 0], "#c7beaa");
   b.profile("gable-core", [[-1.9, eave], [1.9, eave], [0, ridge]], 3.5, [0, 0, -1.75], "#c7beaa");

   // Staggered courses on all four facades; trim the gable bricks to the roof plane.
   for (let row = 0; row < 16; row++) {
      const y0 = floor + row * 0.239;
      const y1 = Math.min(y0 + 0.222, ridge);
      if (y1 <= y0) continue;
      const half0 = y0 <= eave ? 1.9 : Math.max(0, (ridge - y0) * 1.9 / (ridge - eave));
      const half1 = y1 <= eave ? 1.9 : Math.max(0, (ridge - y1) * 1.9 / (ridge - eave));
      for (let col = -4; col <= 4; col++) {
         const x0 = col * 0.59 + (row % 2) * 0.295;
         const x1 = x0 + 0.573;
         const left0 = Math.max(x0, -half0), right0 = Math.min(x1, half0);
         const left1 = Math.max(x0, -half1), right1 = Math.min(x1, half1);
         if (right0 - left0 < 0.02) continue;
         let outline: [number, number][];
         if (right1 - left1 > 0.01) outline = [[left0, y0], [right0, y0], [right1, y1], [left1, y1]];
         else {
            const peakX = x1 < 0 ? x1 : x0 > 0 ? x0 : 0;
            const peakY = Math.min(y1, ridge - Math.abs(peakX) * (ridge - eave) / 1.9);
            outline = [[left0, y0], [right0, y0], [peakX, peakY]];
         }
         for (const side of [-1, 1]) b.profile(`gable-brick-${row}-${col}-${side}`, outline, 0.045, [0, 0, side === 1 ? 1.75 : -1.795], brick[(row + col + 12) % 3]);
      }
      if (y1 <= eave) {
         for (let col = -4; col <= 3; col++) {
            const z0 = Math.max(-1.75, col * 0.59 + (row % 2) * 0.295);
            const z1 = Math.min(1.75, col * 0.59 + (row % 2) * 0.295 + 0.573);
            if (z1 - z0 < 0.02) continue;
            for (const side of [-1, 1]) b.box(`side-brick-${row}-${col}-${side}`, [0.045, y1 - y0, z1 - z0], [side * 1.9225, (y0 + y1) / 2, (z0 + z1) / 2], brick[(row + col + 12) % 3]);
         }
      }
   }

   const pitch = Math.atan2(ridge - eave, 1.9);
   const slopeLength = 2.15 / Math.cos(pitch);
   for (const side of [-1, 1]) {
      b.box(`roof-underlay-${side}`, [slopeLength, 0.10, 3.94], [side * 1.075, ridge - 1.075 * Math.tan(pitch), 0], tiles[0], [0, 0, -side * pitch]);
      for (let row = 0; row < 5; row++) {
         const x = 0.23 + row * 0.425;
         // Alternate tile seams while clipping the end tiles to the same eaves.
         for (let col = -4; col <= 4; col++) {
            const start = Math.max(-1.97, col * 0.58 + (row % 2) * 0.29);
            const end = Math.min(1.97, col * 0.58 + (row % 2) * 0.29 + 0.565);
            if (end - start < 0.04) continue;
            b.box(`roof-tile-${side}-${row}-${col}`, [0.49 / Math.cos(pitch), 0.07, end - start], [side * x, ridge - x * Math.tan(pitch) + 0.085 + (4 - row) * 0.012, (start + end) / 2], tiles[(row * 3 + col + 12) % 4], [0, 0, -side * pitch]);
         }
      }
   }

   // Four chimney walls leave an actual hollow mouth, with a dark recessed interior.
   for (let row = 0; row < 7; row++) {
      const y = 3.04 + row * 0.218;
      for (const side of [-1, 1]) {
         b.box(`chimney-x-${row}-${side}`, [0.13, 0.204, 0.61], [1.02 + side * 0.24, y, -0.92], brick[row % 3]);
         b.box(`chimney-z-${row}-${side}`, [0.35, 0.204, 0.13], [1.02, y, -0.92 + side * 0.24], brick[(row + 1) % 3]);
      }
   }
   b.box("chimney-interior", [0.35, 0.02, 0.35], [1.02, 4.13, -0.92], "#322c24");

   // Door and windows sit proud of the brick surface, panes recessed behind wooden trim.
   b.box("door-recess", [1.0, 2.06, 0.065], [0.83, floor + 1.03, 1.819], "#79421d");
   for (let plank = 0; plank < 4; plank++) b.box(`door-plank-${plank}`, [0.213, 1.98, 0.05], [0.5 + plank * 0.223, floor + 0.99, 1.86], plank % 2 ? "#d87320" : "#e18427");
   for (const x of [0.30, 1.36]) b.box(`door-jamb-${x}`, [0.115, 2.12, 0.14], [x, floor + 1.06, 1.89], "#e58426");
   b.box("door-lintel", [1.18, 0.13, 0.14], [0.83, 2.17, 1.89], "#ef902d");
   for (const x of [0.61, 1.05]) {
      const knob = new IcosahedronGeometry(0.057, 1);
      knob.scale(1, 1, 0.55); knob.translate(x, 0.98, 1.924);
      b.add(`door-knob-${x}`, knob, "#646961", 0.03);
   }

   function window(name: string, center: Point, yaw: number) {
      const box = (part: string, size: Point, local: Point, color: string) => {
         const p = new Vector3(...local).applyAxisAngle(new Vector3(0, 1, 0), yaw).add(new Vector3(...center));
         b.box(`${name}-${part}`, size, p.toArray() as Point, color, [0, yaw, 0]);
      };
      box("recess", [1.05, 1.19, 0.035], [0, 0, 0], "#694322");
      for (const x of [-1, 1]) for (const y of [-1, 1]) box(`pane-${x}-${y}`, [0.38, 0.46, 0.045], [x * 0.23, y * 0.275, 0.025], (x + y) === 0 ? "#254c51" : "#193b41");
      for (const x of [-0.52, 0, 0.52]) box(`vertical-${x}`, [x === 0 ? 0.055 : 0.115, 1.26, 0.14], [x, 0, 0.095], "#df7a22");
      for (const y of [-0.61, 0, 0.61]) box(`horizontal-${y}`, [1.15, y === 0 ? 0.055 : 0.105, 0.14], [0, y, 0.095], "#e48b2d");
      box("sill", [1.25, 0.08, 0.24], [0, -0.68, 0.10], "#d57521");
   }
   window("front-window", [-0.91, 1.52, 1.807], 0);
   window("right-window", [1.956, 1.52, 0.1], Math.PI / 2);
   window("rear-window", [0, 1.52, -1.807], Math.PI);
   window("left-window", [-1.956, 1.52, 0.1], -Math.PI / 2);

   // Faceted garden border stays integrated with the plinth at every object size.
   const shrubs: Point[] = [[-1.75, floor, 1.85], [-1.05, floor, 1.9], [-0.2, floor, 1.9], [1.76, floor, 1.85],
      [2.0, floor, 1.0], [2.0, floor, -0.2], [1.95, floor, -1.45], [-2.0, floor, -1.45], [-2.0, floor, 0.3], [0, floor, -1.9]];
   shrubs.forEach(([x, y, z], cluster) => {
      for (let leaf = 0; leaf < 7; leaf++) {
         const angle = leaf * Math.PI * 2 / 7 + cluster * 0.43;
         const length = 0.26 + seededNoise(cluster * 13 + leaf) * 0.22;
         const g = new ConvexGeometry([new Vector3(0, 0, 0), new Vector3(-0.065, 0.10, 0.11), new Vector3(0.065, 0.10, 0.11), new Vector3(0, length, 0.21), new Vector3(0, 0.16, 0.07), new Vector3(0, 0.08, 0.14)]);
         g.rotateY(angle); g.translate(x, y, z);
         b.add(`border-leaf-${cluster}-${leaf}`, g, leaf % 2 ? "#6e9b24" : "#a8c832");
      }
      if (cluster % 2 === 0) {
         const stem = new CylinderGeometry(0.009, 0.012, 0.22, 5);
         stem.translate(x + 0.11, y + 0.11, z + 0.09);
         b.add(`flower-stem-${cluster}`, stem, "#578022");
         for (let petal = 0; petal < 5; petal++) {
            const angle = petal * Math.PI * 2 / 5;
            const g = new IcosahedronGeometry(1, 0);
            g.scale(0.035, 0.027, 0.068); g.translate(0, 0, 0.055); g.rotateY(angle); g.rotateX(0.8);
            g.translate(x + 0.11, y + 0.24, z + 0.09);
            b.add(`flower-${cluster}-${petal}`, g, cluster % 4 ? "#ffb82d" : "#fff1cb");
         }
         const g = new IcosahedronGeometry(0.03, 0); g.translate(x + 0.11, y + 0.24, z + 0.09);
         b.add(`flower-center-${cluster}`, g, "#eaa11b");
      }
   });
   return b.finish(`house-${variant}`, "assets/reconstruction/farm-props/house-reference.png");
}

// Keep the public variant map, but do not build unused exterior variants on import.
const models: Partial<Record<HouseVariant, ReturnType<typeof buildHouse>>> = {};
const getModel = (variant: HouseVariant) => models[variant] ??= buildHouse(variant);
export const HOUSE_MODELS = {
   get "white-slate"() { return getModel("white-slate"); },
   get "brick-terracotta"() { return getModel("brick-terracotta"); },
};
export const createHouseModel = (variant: HouseVariant = "white-slate") => createPrimaryModel(HOUSE_MODELS[variant]);
