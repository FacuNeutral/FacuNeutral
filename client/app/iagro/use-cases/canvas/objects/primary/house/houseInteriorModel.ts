import { BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Euler, Float32BufferAttribute, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, SRGBColorSpace, Vector3 } from "three";
import { dashboardTexture } from "../../../shared/dashboardTexture";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CROP_GEOMETRIES } from "../../environmental/crops/cropGeometry";
import { vegetationModel } from "../../environmental/terrain-vegetation/vegetationModel";

type V = [number, number, number];
type Surface = "brick" | "wood" | "rug";

/** Original, deterministic material maps; the reference image is never used as a billboard. */
function surfaceMap(kind: Surface) {
   const canvas = document.createElement("canvas");
   canvas.width = canvas.height = 512;
   const ctx = canvas.getContext("2d")!;
   let seed = 429;
   const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
   ctx.fillStyle = kind === "wood" ? "#b77c3f" : kind === "brick" ? "#ce7955" : "#d8b888";
   ctx.fillRect(0, 0, 512, 512);
   for (let i = 0; i < 13000; i++) {
      const x = random() * 512, y = random() * 512;
      ctx.strokeStyle = `rgba(${random() > 0.5 ? "255,225,175" : "60,28,10"},${kind === "rug" ? 0.16 : 0.07})`;
      ctx.lineWidth = kind === "wood" ? 0.5 + random() : 0.7;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + (kind === "wood" ? 12 + random() * 110 : 1 + random() * 4), y + (kind === "wood" ? Math.sin(x * 0.02) * 2 : random() * 4)); ctx.stroke();
   }
   if (kind === "wood") {
      for (let i = 0; i < 9; i++) {
         ctx.strokeStyle = "#88532b44";
         ctx.beginPath(); ctx.ellipse(random() * 512, random() * 512, 18 + random() * 26, 2 + random() * 3, 0, 0, Math.PI * 2); ctx.stroke();
      }
   }
   if (kind === "rug") {
      ctx.strokeStyle = "#727148"; ctx.lineWidth = 26; ctx.strokeRect(31, 31, 450, 450);
      ctx.strokeStyle = "#a38f5c"; ctx.lineWidth = 3; ctx.strokeRect(57, 57, 398, 398);
      for (let y = 0; y < 512; y += 3) { ctx.fillStyle = "#fff4d215"; ctx.fillRect(0, y, 512, 1); }
      for (let x = 0; x < 512; x += 3) { ctx.fillStyle = "#503b2814"; ctx.fillRect(x, 0, 1, 512); }
   }
   const texture = new CanvasTexture(canvas);
   texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8;
   texture.name = `house-interior-${kind}-512`;
   return texture;
}

export interface InteriorBatch { geometry: BufferGeometry; material: MeshStandardMaterial }
let cached: InteriorBatch[] | undefined;

/** Shared material batches keep the detailed furniture to a small number of draw calls. */
export function getHouseInteriorModel(): InteriorBatch[] {
   if (cached) return cached;
   const wood = surfaceMap("wood"), brick = surfaceMap("brick"), rug = surfaceMap("rug");
   const materials = {
      brick: new MeshStandardMaterial({ map: brick, bumpMap: brick, bumpScale: 0.014, roughness: 0.86, vertexColors: true }),
      wood: new MeshStandardMaterial({ map: wood, bumpMap: wood, bumpScale: 0.009, roughness: 0.42, vertexColors: true }),
      rug: new MeshStandardMaterial({ map: rug, bumpMap: rug, bumpScale: 0.018, roughness: 1, vertexColors: true }),
      matte: new MeshStandardMaterial({ roughness: 0.82, vertexColors: true }),
      metal: new MeshStandardMaterial({ roughness: 0.35, metalness: 0.55, vertexColors: true }),
      ceramic: new MeshStandardMaterial({ roughness: 0.23, vertexColors: true }),
      leaf: new MeshStandardMaterial({ roughness: 0.62, vertexColors: true }),
      outdoorLeaf: new MeshStandardMaterial({ roughness: 0.62, vertexColors: true }),
      grass: new MeshStandardMaterial({ roughness: 0.82, vertexColors: true }),
      screen: new MeshStandardMaterial({ color: "black", emissive: "white", emissiveMap: dashboardTexture("system"), toneMapped: false }),
      phone: new MeshStandardMaterial({ color: "black", emissive: "white", emissiveMap: dashboardTexture("phone"), toneMapped: false }),
      window: new MeshStandardMaterial({ color: "#dce9e8", transparent: true, opacity: 0.12, depthWrite: false, roughness: 0.12, metalness: 0.05 }),
   };
   type Mat = keyof typeof materials;
   materials.wood.userData.woodSurface = "all";
   const parts = Object.fromEntries(Object.keys(materials).map(k => [k, []])) as Record<Mat, BufferGeometry[]>;
   // Build repeated primitives once; copies retain the exact bevels and vertex layout.
   const templates = new Map<string, BufferGeometry>();
   const primitive = (key: string, build: () => BufferGeometry) => {
      let geometry = templates.get(key);
      if (!geometry) {
         const source = build();
         // Primitive.clone() invokes its constructor again; cache a plain buffer instead.
         geometry = source.index ? source.toNonIndexed() : new BufferGeometry().copy(source);
         source.dispose();
         templates.set(key, geometry);
      }
      return geometry.clone();
   };
   let frame = new Matrix4();
   const add = (geometry: BufferGeometry, p: V, color: string, material: Mat, rotation: V = [0, 0, 0]) => {
      geometry.applyMatrix4(new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...rotation)), new Vector3(1, 1, 1)));
      geometry.applyMatrix4(frame);
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      if (g !== geometry) geometry.dispose();
      const c = new Color(color), colors = new Float32Array(g.getAttribute("position").count * 3);
      for (let i = 0; i < colors.length; i += 3) { colors[i] = c.r; colors[i + 1] = c.g; colors[i + 2] = c.b; }
      g.setAttribute("color", new Float32BufferAttribute(colors, 3));
      parts[material].push(g);
   };
   const box = (s: V, p: V, color: string, m: Mat = "wood", r: V = [0, 0, 0], bevel = 0.015) => add(primitive(`box:${s}:${bevel}`, () => bevel ? new RoundedBoxGeometry(...s, 1, Math.min(bevel, ...s.map(v => v / 4))) : new BoxGeometry(...s)), p, color, m, r);
   const sphere = (s: V, p: V, color: string, m: Mat = "leaf", r: V = [0, 0, 0]) => { const g = primitive("sphere", () => new SphereGeometry(1, 8, 6)); g.scale(...s); add(g, p, color, m, r); };
   const cylinder = (top: number, bottom: number, h: number, p: V, color: string, m: Mat = "wood", r: V = [0, 0, 0]) => add(primitive(`cylinder:${top}:${bottom}:${h}`, () => new CylinderGeometry(top, bottom, h, 12)), p, color, m, r);
   // Preserve the existing botanical silhouettes and facet colors in the room batches.
   const foliage = (source: BufferGeometry, p: V, scale: V, rotation: V = [0, 0, 0], outdoor = false) => {
      const geometry = source.clone();
      geometry.applyMatrix4(new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...rotation)), new Vector3(...scale)));
      geometry.applyMatrix4(frame);
      if (!geometry.hasAttribute("uv")) geometry.setAttribute("uv", new Float32BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 2), 2));
      parts[outdoor ? "outdoorLeaf" : "leaf"].push(geometry);
   };
   const book = (x: number, y: number, z: number, h: number, color: string, tilt = 0) => {
      box([0.075, h, 0.20], [x, y + h / 2, z], color, "matte", [0, 0, tilt]);
      box([0.052, h - 0.035, 0.205], [x, y + h / 2, z + 0.006], "#d6c399", "matte", [0, 0, tilt]);
      for (const offset of [-0.3, 0.3]) box([0.077, 0.013, 0.007], [x, y + h * (0.5 + offset), z + 0.111], "#bb914f", "matte");
   };
   const plant = (x: number, y: number, z: number, size: number) => {
      cylinder(size * 0.39, size * 0.28, size * 0.59, [x, y + size * 0.295, z], "#e2c998", "ceramic");
      cylinder(size * 0.35, size * 0.35, 0.025, [x, y + size * 0.6, z], "#4d321b", "matte");
      foliage(CROP_GEOMETRIES["round-leaf"], [x, y + size * 0.59, z], [size * 0.9, size * 1.05, size * 0.9]);
   };

   // Cutaway uses the exterior's original footprint and ground pivot.
   box([4.35, 0.07, 4.05], [0, 0.035, 0], "#91ad22", "grass");
   box([3.85, 0.075, 3.65], [0, 0.08, 0], "#74502c");
   for (let row = 0; row < 18; row++) for (let col = 0; col < 4; col++) {
      const start = Math.max(-1.9, -2.8 + col * 1.28 + (row % 3) * 0.4), end = Math.min(1.9, -2.8 + (col + 1) * 1.28 + (row % 3) * 0.4);
      if (end > start) box([end - start - 0.008, 0.035, 0.197], [(start + end) / 2, 0.131, -1.72 + row * 0.20], row % 3 ? "#e9b678" : "#cf9a61");
   }
   // Mortar and masonry, including the real window opening on the left wall.
   box([3.95, 2.65, 0.12], [0, 1.42, -1.79], "#85503a", "matte");
   for (const [z, w, y, h] of [[-1.04, 1.5, 1.42, 2.65], [1.43, 0.67, 1.42, 2.65], [0.36, 1.48, 0.65, 1.1], [0.36, 1.48, 2.65, 0.18]]) box([0.12, h, w], [-1.91, y, z], "#85503a", "matte");
   for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 9; col++) {
         const a = Math.max(-1.98, -2.25 + col * 0.49 + (row % 2) * 0.245), b = Math.min(1.98, -2.25 + (col + 1) * 0.49 + (row % 2) * 0.245);
         if (b <= a) continue;
         const y = 0.23 + row * 0.222, color = ["#e99769", "#e8a073", "#ce8055", "#f0a16b"][(row * 7 + col * 3) % 4];
         box([b - a - 0.012, 0.209, 0.20], [(a + b) / 2, y, -1.80], color, "brick");
         const z = (a + b) / 2;
         if (!(z > -0.45 && z < 1.17 && y > 1.1 && y < 2.55)) box([0.20, 0.209, b - a - 0.012], [-1.91, y, z], color, "brick");
      }
   }
   // Desk and four-pane window are authored in a local wall frame.
   frame = new Matrix4().makeRotationY(Math.PI / 2);
   box([1.38, 1.35, 0.035], [-0.32, 1.87, -1.855], "#fff6cb", "window");
   for (const x of [-1.04, -0.32, 0.40]) box([0.075, 1.5, 0.14], [x, 1.87, -1.77], "#eda550");
   for (const y of [1.14, 1.87, 2.60]) box([1.56, 0.075, 0.14], [-0.32, y, -1.77], "#e9a04a");
   box([1.69, 0.07, 0.27], [-0.32, 1.12, -1.74], "#eab15d");
   box([2.62, 0.115, 0.71], [-0.06, 0.97, -1.28], "#ffc176");
   for (const x of [-1.25, 1.12]) for (const z of [-1.55, -1.02]) box([0.09, 0.8, 0.09], [x, 0.52, z], "#b87734");
   box([0.54, 0.74, 0.57], [-1.50, 0.51, -1.25], "#c38845");
   box([0.66, 0.08, 0.70], [-1.50, 0.91, -1.25], "#ecb66d");
   for (let i = 0; i < 3; i++) {
      box([0.48, 0.21, 0.04], [-1.50, 0.28 + i * 0.23, -0.946], "#d49951");
      box([0.11, 0.022, 0.025], [-1.50, 0.29 + i * 0.23, -0.914], "#64451c", "metal");
   }
   box([1.20, 0.22, 0.40], [0.57, 0.80, -1.40], "#c38c4a");
   cylinder(0.02, 0.02, 0.025, [0.93, 0.81, -1.18], "#a27732", "metal", [Math.PI / 2, 0, 0]);
   const monitorX = -0.45;
   box([0.91, 0.61, 0.07], [monitorX, 1.52, -1.46], "#313735", "metal");
   add(new PlaneGeometry(.84, .53), [monitorX, 1.52, -1.412], "#ffffff", "screen");
   box([0.085, 0.17, 0.07], [monitorX, 1.15, -1.46], "#2c302c", "metal");
   box([0.36, 0.035, 0.24], [monitorX, 1.045, -1.43], "#2c302c", "metal");
   box([0.67, 0.026, 0.23], [monitorX, 1.045, -1.14], "#30332e", "metal");
   for (let row = 0; row < 4; row++) for (let col = 0; col < 13; col++) box([0.040, 0.008, 0.039], [monitorX + (col - 6) * 0.046, 1.063, -1.22 + row * 0.05], "#606057", "matte", [0, 0, 0], 0);
   box([0.36, 0.012, 0.26], [0.47, 1.041, -1.13], "#403a2b", "matte");
   // Continuous ergonomic shell and recessed wheel, without raised button caps.
   const mouseShell = new SphereGeometry(1, 24, 16);
   mouseShell.scale(0.071, 0.037, 0.106);
   add(mouseShell, [0.47, 1.073, -1.12], "#282d2c", "matte");
   box([0.125, 0.014, 0.183], [0.47, 1.058, -1.12], "#161b1b", "matte", [0, 0, 0], 0.006);
   box([0.013, 0.006, 0.037], [0.47, 1.106, -1.153], "#111616", "matte", [0, 0, 0], 0.003);
   cylinder(0.009, 0.009, 0.009, [0.47, 1.109, -1.16], "#747b76", "metal", [0, 0, Math.PI / 2]);
   box([0.68, 0.13, 0.33], [0.70, 1.12, -1.52], "#fff2d6", "ceramic");
   for (let i = 0; i < 4; i++) cylinder(0.018, 0.022, 0.48 + (i % 2) * 0.07, [0.42 + i * 0.18, 1.42, -1.60], "#fff7e1", "ceramic");
   // Animated router diodes are separate from the static furniture batches.
   cylinder(0.07, 0.05, 0.14, [-1.03, 1.10, -1.22], "#3f4239", "metal");
   for (let i = 0; i < 4; i++) cylinder(0.006, 0.006, 0.19, [-1.07 + i * 0.022, 1.24, -1.22], "#c5bda3", "metal", [0, 0, (i - 2) * 0.13]);
   box([0.15, 0.29, 0.025], [-1.48, 1.10, -1.22], "#242d2c", "metal", [-0.25, 0, 0]);
   add(new PlaneGeometry(.125, .237), [-1.48, 1.104, -1.205], "#ffffff", "phone", [-.25, 0, 0]);
   box([0.21, 0.025, 0.15], [-1.48, 0.97, -1.22], "#3c4039", "metal");
   plant(-1.75, 0.95, -1.34, 0.10);
   box([1.07, 0.08, 0.28], [0.84, 2.34, -1.63], "#e4a653");
   plant(0.52, 2.38, -1.59, 0.16);
   book(0.83, 2.38, -1.59, 0.36, "#537341"); book(0.94, 2.38, -1.59, 0.40, "#b18a4f"); book(1.05, 2.38, -1.59, 0.31, "#897650");
   frame = new Matrix4();
   // Olive upholstered chair with vertical legs grounded on the rug.
   frame.makeRotationY(Math.PI / 2);
   for (const x of [-0.29, 0.29]) for (const z of [-0.25, 0.25]) box([0.065, 0.43, 0.065], [x, 0.385, z], "#c98b42", "wood");
   box([0.70, 0.12, 0.62], [0, 0.68, 0], "#8d8950", "matte", [0, 0, 0], 0.05);
   box([0.73, 0.075, 0.64], [0, 0.59, 0], "#b07c39");
   for (const x of [-0.31, 0.31]) box([0.05, 0.72, 0.05], [x, 0.90, 0.28], "#c68e48", "wood", [0.15, 0, 0]);
   box([0.69, 0.53, 0.105], [0, 1.02, 0.30], "#96935c", "matte", [0.15, 0, 0], 0.04);
   frame = new Matrix4();
   box([2.25, 0.026, 2.06], [0.14, 0.169, 0.52], "#ffffff", "rug", [0, 0, 0], 0);
   for (let i = 0; i < 66; i++) for (const side of [-1, 1]) cylinder(0.005, 0.005, 0.13, [-0.94 + i * 0.033, 0.17, 0.52 + side * 1.08], "#dfc395", "matte", [Math.PI / 2, 0, 0]);
   // Framed landscape on the back wall.
   box([0.63, 0.82, 0.07], [-1.07, 2.05, -1.64], "#e5a449");
   box([0.52, 0.70, 0.015], [-1.07, 2.05, -1.594], "#e7d8b3", "matte");
   box([0.39, 0.53, 0.008], [-1.07, 2.05, -1.58], "#b0c6ad", "matte");
   sphere([0.21, 0.10, 0.009], [-1.11, 1.91, -1.566], "#678b4e", "matte");
   sphere([0.14, 0.11, 0.009], [-0.99, 1.88, -1.55], "#9ba44e", "matte");
   sphere([0.044, 0.027, 0.008], [-1.16, 2.18, -1.56], "#f5e9ba", "matte");
   // Deep fireplace, masonry jambs and a true arched opening.
   box([1.35, 0.16, 0.71], [0.47, 0.23, -1.29], "#eed1a0", "brick");
   box([0.88, 1.12, 0.035], [0.47, 0.82, -1.67], "#39241a", "matte");
   for (let row = 0; row < 6; row++) for (const side of [-1, 1]) box([0.25, 0.18, 0.42], [0.47 + side * 0.50, 0.41 + row * 0.19, -1.44], row % 2 ? "#e49764" : "#d68153", "brick");
   for (let i = 0; i < 9; i++) {
      const a = Math.PI * i / 8;
      box([0.19, 0.24, 0.43], [0.47 + Math.cos(a) * 0.5, 1.16 + Math.sin(a) * 0.28, -1.44], "#e69760", "brick", [0, 0, a - Math.PI / 2]);
   }
   box([1.24, 0.20, 0.39], [0.47, 1.61, -1.48], "#d58859", "brick");
   box([1.69, 0.12, 0.56], [0.47, 1.78, -1.44], "#e3a553");
   for (let row = 0; row < 7; row++) for (const side of [-1, 1]) {
      box([0.13, 0.205, 0.55], [0.47 + side * 0.27, 1.95 + row * 0.21, -1.53], row % 2 ? "#ee9c69" : "#d9895c", "brick");
      box([0.42, 0.205, 0.13], [0.47, 1.95 + row * 0.21, -1.53 + side * 0.21], "#dd8f60", "brick");
   }
   box([0.39, 0.02, 0.31], [0.47, 3.13, -1.53], "#33241b", "matte");
   book(-0.03, 1.85, -1.44, 0.32, "#687d41"); book(0.08, 1.85, -1.44, 0.37, "#c49a59");
   plant(1.07, 1.85, -1.40, 0.22);
   for (let i = 0; i < 4; i++) cylinder(0.067, 0.073, 0.45, [0.28 + (i % 2) * 0.34, 0.38 + Math.floor(i / 2) * 0.1, -1.37], "#694020", "wood", [0.25, 0, (i % 2 ? 1 : -1) * 0.9]);
   for (let i = 0; i < 5; i++) cylinder(0.016, 0.016, 0.34, [0.03 + i * 0.22, 0.47, -1.03], "#393d32", "metal");
   for (const y of [0.40, 0.57]) cylinder(0.017, 0.017, 0.96, [0.47, y, -1.03], "#494b39", "metal", [0, 0, Math.PI / 2]);
   // Open book cabinet and small tower with its blue status LED.
   for (const x of [1.24, 1.91]) box([0.075, 1.02, 0.44], [x, 0.66, -1.20], "#ce934c");
   box([0.73, 0.94, 0.04], [1.575, 0.63, -1.42], "#8c622f");
   for (const y of [0.18, 0.64, 1.16]) box([0.79, 0.075, 0.49], [1.575, y, -1.20], "#e7ac62");
   for (let i = 0; i < 5; i++) book(1.33 + i * 0.115, i % 2 ? 0.22 : 0.68, -1.20, 0.28 + i % 3 * 0.05, ["#718044", "#c99f61", "#b59c6b"][i % 3], i === 4 ? 0.15 : 0);
   for (let i = 0; i < 4; i++) book(1.35 + i * 0.12, 0.22, -1.20, 0.32, ["#9c754d", "#bfac7a"][i % 2]);
   box([0.30, 0.43, 0.27], [1.58, 1.41, -1.20], "#353b36", "metal", [0, 0, 0], 0.04);
   sphere([0.009, 0.009, 0.006], [1.52, 1.29, -1.055], "#42bcec", "matte");
   plant(1.34, 0.15, -0.57, 0.33);
   for (let i = 0; i < 9; i++) {
      const x = i % 2 ? 2.04 : -2.04, z = -1.5 + Math.floor(i / 2) * 0.80;
      foliage(CROP_GEOMETRIES["long-leaf"], [x, 0.07, z], [0.20, 0.24, 0.20], [0, i * 2.4, 0], true);
      if (i % 3 === 0) {
         const type = (["daisies", "cosmos", "blue-flowers"] as const)[i / 3];
         foliage(vegetationModel(type).geometry, [x, 0.07, z + 0.20], [0.65, 0.75, 0.65], [0, i * 0.7, 0], true);
      }
   }
   cached = (Object.keys(materials) as Mat[]).map(key => {
      const geometry = mergeGeometries(parts[key])!;
      parts[key].forEach(part => part.dispose());
      geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      geometry.name = `house-room-${key}`;
      materials[key].userData.labPreview = true;
      return { geometry, material: materials[key] };
   });
   templates.forEach(geometry => geometry.dispose());
   return cached;
}
