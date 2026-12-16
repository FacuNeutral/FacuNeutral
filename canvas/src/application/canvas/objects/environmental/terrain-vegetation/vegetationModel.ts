import { BufferGeometry, DoubleSide, Float32BufferAttribute, CylinderGeometry, IcosahedronGeometry, Quaternion, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { assembleEnvironmentModel, paintFacets, type EnvironmentModel } from "../../../shared/environmentModel";
import type { TerrainVegetation, VegetationStage } from "../../../shared/terrainVegetation";
import { tintGrassDecoration } from "../../../state/terrainTextureTuning";

const cache = new Map<string, EnvironmentModel>();
const TAU = Math.PI * 2;
type Point = [number, number, number];

/** Closed, folded blades keep the silhouette readable from either side. */
function leaf(parts: BufferGeometry[], origin: Point, length: number, width: number, angle: number, rise: number, color = "#5e8b1e") {
   const points = [[0, 0, 0], [-width, length * rise * 0.4, length * 0.42],
      [0, length * rise * 0.55 + width * 0.35, length * 0.48], [width, length * rise * 0.4, length * 0.42],
      [0, length * rise, length], [0, length * rise * 0.4 - width * 0.12, length * 0.45]];
   const geometry = new ConvexGeometry(points.map(p => new Vector3(...p as Point)));
   geometry.rotateY(angle); geometry.translate(...origin);
   parts.push(paintFacets(geometry, color, 0.08, color === "#3f772a" ? "#719736" : "#a7bd38"));
}
function stem(parts: BufferGeometry[], from: Point, to: Point, radius = 0.012, color = "#587927") {
   const a = new Vector3(...from), b = new Vector3(...to), direction = b.clone().sub(a);
   const geometry = new CylinderGeometry(radius * 0.7, radius, direction.length(), 5);
   geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize()));
   geometry.translate(...a.add(b).multiplyScalar(0.5).toArray() as Point);
   parts.push(paintFacets(geometry, color, 0.06));
}

function bulb(parts: BufferGeometry[], position: Point, scale: Point, color: string, detail = 0) {
   const geometry = new IcosahedronGeometry(1, detail);
   geometry.scale(...scale); geometry.translate(...position);
   parts.push(paintFacets(geometry, color, 0.09));
}

function bloom(parts: BufferGeometry[], position: Point, radius: number, petals: number, color: string, center: string, cup = false) {
   const rotation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5);
   for (let i = 0; i < petals; i++) {
      const width = radius * (cup ? 0.63 : petals > 14 ? 0.12 : 0.25);
      const geometry = new ConvexGeometry([
         new Vector3(-width * 0.25, 0, radius * 0.12), new Vector3(width * 0.25, 0, radius * 0.12),
         new Vector3(-width, radius * 0.08, radius * 0.72), new Vector3(width, radius * 0.08, radius * 0.72),
         new Vector3(-width * 0.65, radius * (cup ? 0.4 : 0.12), radius),
         new Vector3(width * 0.65, radius * (cup ? 0.4 : 0.12), radius),
         new Vector3(0, -radius * 0.07, radius * 0.53), new Vector3(0, radius * 0.19, radius * 0.6),
      ]);
      geometry.rotateY(i * TAU / petals); geometry.applyQuaternion(rotation); geometry.translate(...position);
      parts.push(paintFacets(geometry, color, 0.065));
   }
   bulb(parts, [position[0], position[1] + 0.018, position[2]], [radius * 0.3, radius * 0.17, radius * 0.3], center, 1);
}

/** Four open facets retain the folded ridge without a hidden underside. */
function grassBlade(parts: BufferGeometry[], origin: Point, length: number, width: number, angle: number, rise: number, color: string) {
   const base: Point = [0, 0, 0];
   const left: Point = [-width, length * rise * 0.4, length * 0.42];
   const ridge: Point = [0, length * rise * 0.55 + width * 0.35, length * 0.48];
   const right: Point = [width, length * rise * 0.4, length * 0.42];
   const tip: Point = [0, length * rise, length];
   const geometry = new BufferGeometry();
   geometry.setAttribute("position", new Float32BufferAttribute([
      ...base, ...left, ...ridge, ...left, ...tip, ...ridge,
      ...tip, ...right, ...ridge, ...right, ...base, ...ridge,
   ], 3));
   geometry.rotateY(angle); geometry.translate(...origin);
   parts.push(paintFacets(geometry, color, 0.08, "#a7bd38"));
}

function grass(parts: BufferGeometry[], stage: VegetationStage) {
   const height = [0.15, 0.31, 0.49, 0.62][stage];
   for (let i = 0; i < 7; i++) {
      const angle = stage === 3 ? 0.7 + Math.sin(i * 13) * 0.5 : i * 2.4;
      const reach = height * (stage === 3 ? 0.56 : 0.3);
      grassBlade(parts, [Math.sin(i * 3) * 0.025, 0, Math.cos(i * 3) * 0.025], reach, 0.028 + height * 0.035, angle, (height / reach) * (0.65 + (i % 3) * 0.14), i % 2 ? "#638c13" : "#91ac19");
   }
}

function tomato(parts: BufferGeometry[], stage: VegetationStage) {
   const height = [0.28, 0.62, 0.69, 0.75][stage];
   stem(parts, [0, 0, 0], [0, height, 0], 0.019);
   const branches = stage === 0 ? 4 : 13;
   for (let i = 0; i < branches; i++) {
      const angle = i * 2.4, y = height * (0.2 + i / branches * 0.7), reach = stage === 0 ? 0.15 : 0.25;
      const end: Point = [Math.sin(angle) * reach, y + 0.065, Math.cos(angle) * reach];
      stem(parts, [0, y, 0], end, 0.009);
      for (let j = 0; j < 5; j++) {
         const t = 0.25 + j * 0.16;
         leaf(parts, [end[0] * t, y + 0.065 * t, end[2] * t], reach * 0.85, 0.055, angle + (j % 2 ? 0.8 : -0.8), 0.3, "#3f772a");
      }
      if (stage === 1 && i % 2 === 0) bloom(parts, end, 0.045, 5, "#ffd335", "#bb9b17");
      if (stage >= 2 && i % 2 === 0) {
         const fruit: Point = [end[0], end[1] - 0.09, end[2]];
         stem(parts, end, fruit, 0.008);
         bulb(parts, fruit, [0.073, 0.084, 0.073], stage === 3 ? (i === 8 ? "#ee971d" : "#e43718") : (i === 4 ? "#e9a01f" : "#8fab25"), 1);
         for (let k = 0; k < 5; k++) leaf(parts, [fruit[0], fruit[1] + 0.075, fruit[2]], 0.045, 0.01, k * TAU / 5, -0.4, "#397226");
      }
   }
}

function wheat(parts: BufferGeometry[], stage: VegetationStage) {
   for (let i = 0; i < 5; i++) {
      const x = Math.sin(i * 2.4) * 0.055, z = Math.cos(i * 2.4) * 0.055;
      const height = (stage === 3 ? 0.09 : stage === 0 ? 0.36 : 0.56) * (0.8 + i * 0.065);
      const bend = stage === 2 ? 0.18 : 0.012;
      const end: Point = [x + bend, height, z];
      stem(parts, [x, 0, z], end, 0.009, "#587927");
      if (stage === 3) {
         leaf(parts, [x, 0.004, z], 0.10, 0.009, i * 2.4, 0.03, "#3f772a");
         continue;
      }
      for (let j = 0; j < 3; j++) leaf(parts, [x + bend * j / 4, height * j / 4, z], 0.19, 0.026, i + j * 2.4, 0.85, "#3f772a");
      for (let j = 0; j < 5; j++) for (const side of [-1, 1]) {
         const position: Point = [end[0] + side * 0.019 + j * bend * 0.14, height + j * 0.027, z];
         const grain = new IcosahedronGeometry(1, 0);
         grain.scale(0.019, 0.037, 0.018); grain.rotateZ(-side * 0.45 - bend);
         grain.translate(...position); parts.push(paintFacets(grain, "#ffca1c", 0.065));
         stem(parts, position, [position[0] + side * 0.024, position[1] + 0.06, z], 0.0015, "#ffca1c");
      }
   }
}

function flower(parts: BufferGeometry[], type: TerrainVegetation) {
   const height = type === "sunflowers" ? 0.68 : type === "flower-spikes" ? 0.6 : type === "clover" ? 0.27 : 0.44;
   stem(parts, [0, 0, 0], [0.025, height, 0], 0.012);
   if (type !== "clover") for (let i = 0; i < 7; i++) {
      leaf(parts, [0, 0.012, 0], 0.2 + (i % 3) * 0.025, 0.049, i * 2.4, 0.75 + (i % 3) * 0.2, "#3f772a");
   }
   for (let i = 0; i < 7; i++) {
      const y = type === "seed-heads" || type === "dandelions" ? 0.015 : i * height * 0.095;
      if (type === "clover") {
         for (let k = 0; k < 3; k++) bulb(parts, [Math.sin(i * 2.4) * 0.1 + Math.sin(k * TAU / 3) * 0.035, y, Math.cos(i * 2.4) * 0.1 + Math.cos(k * TAU / 3) * 0.035], [0.045, 0.018, 0.05], "#57913a");
      } else leaf(parts, [0, y, 0], type === "sunflowers" ? 0.19 : 0.14, type === "sunflowers" ? 0.069 : 0.037, i * 2.4, 0.5, type === "sunflowers" ? "#3f772a" : undefined);
   }
   const top: Point = [0.025, height, 0];
   if (type === "seed-heads") bulb(parts, top, [0.087, 0.087, 0.087], "#f4edd2", 1);
   else if (type === "flower-spikes") {
      for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) bulb(parts,
         [top[0] + Math.sin(j * TAU / 3 + i) * 0.02, height + i * 0.024, Math.cos(j * TAU / 3 + i) * 0.02],
         [0.033 - i * 0.002, 0.025, 0.029 - i * 0.002], i % 2 ? "#be3bce" : "#922aae");
   } else if (type === "clover") {
      for (let i = 0; i < 23; i++) {
         const y = (i / 23) * 2 - 1, r = Math.sqrt(1 - y * y);
         bulb(parts, [top[0] + Math.sin(i * 2.4) * r * 0.055, height + y * 0.063, Math.cos(i * 2.4) * r * 0.055], [0.023, 0.038, 0.023], i % 2 ? "#dc83b6" : "#efadd0");
      }
   } else {
      const color = type === "poppies" ? "#ef3327" : type === "cosmos" ? "#d97bc5" : type === "blue-flowers" ? "#639ee7" : type === "daisies" ? "#fff6dd" : "#ffca1c";
      const radius = type === "sunflowers" ? 0.19 : type === "blue-flowers" ? 0.085 : 0.14;
      bloom(parts, top, radius, type === "dandelions" ? 24 : type === "poppies" ? 6 : type === "blue-flowers" ? 5 : type === "cosmos" ? 8 : 12, color, type === "sunflowers" || type === "poppies" ? "#52351e" : "#edbf32", type === "poppies");
      if (type === "blue-flowers" || type === "daisies") for (let i = 0; i < 2; i++) {
         const bud: Point = [i ? 0.1 : -0.1, height * (i ? 0.72 : 0.85), 0.045];
         stem(parts, [0, height * 0.35, 0], bud, 0.007);
         bloom(parts, bud, radius * 0.66, type === "blue-flowers" ? 5 : 10, color, "#ebbd31");
      }
   }
}

/** Immutable cached geometry: one draw call per botanical type and state. */
export function vegetationModel(type: TerrainVegetation, stage: VegetationStage = 0): EnvironmentModel {
   const key = `${type}-${stage}`;
   let model = cache.get(key);
   if (!model) {
      const parts: BufferGeometry[] = [];
      if (type === "tall-grass") grass(parts, stage);
      else if (type === "tomatoes") tomato(parts, stage);
      else if (type === "wheat") wheat(parts, stage);
      else flower(parts, type);
      model = assembleEnvironmentModel(key, parts);
      tintGrassDecoration(model.material, type !== "tall-grass", true, type === "tomatoes" || type === "sunflowers");
      if (type === "tall-grass") model.material.side = DoubleSide;
      model.source = "assets/reference-render/objetcs/terrain-vegetation/";
      cache.set(key, model);
   }
   return model;
}
