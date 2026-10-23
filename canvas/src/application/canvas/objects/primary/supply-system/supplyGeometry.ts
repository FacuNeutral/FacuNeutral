import { createWaterMaterial } from "../../../shared/waterMaterial";
import { BufferGeometry, CircleGeometry, Color, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, MeshStandardMaterial, MeshPhysicalMaterial, DoubleSide, TubeGeometry, CatmullRomCurve3, Vector3, DataTexture, TextureLoader, RepeatWrapping, SRGBColorSpace, LinearFilter, LinearMipmapLinearFilter } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CanvasTexture, EquirectangularReflectionMapping } from "three";
import { PrimaryBuilder, seededNoise } from "../primaryGeometry";
import { ENCLOSURE_WOOD_COLOR, ENCLOSURE_WOOD_EDGE_COLOR } from "../enclosure/enclosureModel";
import { paintFacets, type EnvironmentModel } from "../../../shared/environmentModel";
import { supplyMetalTextureUrl } from "../../../assets/manifest";
import { SUPPLY_TANK_SCALE, SUPPLY_PIPE_RADIUS, SUPPLY_REFERENCE_SCALE, SUPPLY_TANK_X, SUPPLY_CONTAINER_X, SUPPLY_CONTAINER_SCALE, SUPPLY_CONTAINER_EXTENSION } from "./SupplySystem.types";

const wood = ENCLOSURE_WOOD_COLOR, metal = "#f0f2f5";

/** Project the metal sheet onto each flat face at a consistent local scale. */
function metalUVs(geometry: BufferGeometry) {
   const position = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
   const uv: number[] = [];
   for (let i = 0; i < position.count; i++) {
      const point = [position.getX(i), position.getY(i), position.getZ(i)];
      const faceNormal = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
      const axes = [0, 1, 2].filter(axis => axis !== faceNormal.indexOf(Math.max(...faceNormal)));
      if (faceNormal[1] < 0.5) {
         // Keep every sheet upright, including panels whose dominant normal is X.
         uv.push(point[0] * normal.getZ(i) - point[2] * normal.getX(i), point[1]);
      } else uv.push(point[axes[0]], point[axes[1]]);
   }
   geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
   return geometry;
}
const tank = new PrimaryBuilder();
for (const x of [-0.65, 0.65]) for (const z of [-0.65, 0.65]) {
   tank.box(`leg-${x}-${z}`, [0.23, 1.5, 0.23], [x, 0.75, z], wood);
   for (const y of [1.35, 1.48]) {
      const bolt = new CylinderGeometry(0.049, 0.049, 0.036, 6);
      bolt.rotateX(Math.PI / 2); bolt.translate(x, y, z + Math.sign(z) * 0.13);
      tank.add(`support-bolt-${x}-${z}-${y}`, bolt, metal);
   }
}
for (const z of [-0.65, 0.65]) for (const y of [0.45, 1.4]) tank.box(`cross-rail-x-${z}-${y}`, [1.52, 0.22, 0.2], [0, y, z], wood);
for (const x of [-0.65, 0.65]) for (const y of [0.45, 1.4]) tank.box(`cross-rail-z-${x}-${y}`, [0.2, 0.22, 1.52], [x, y, 0], wood);

// Leave a real 60-degree opening facing +Z; glass never covers an opaque body.
const shell = new CylinderGeometry(0.72, 0.72, 1.76, 10, 3, true, Math.PI / 6, Math.PI * 5 / 3);
shell.translate(0, 2.48, 0); tank.add("metal-shell", shell, metal, 0.02);
for (const y of [1.61, 3.35]) {
   const band = new CylinderGeometry(0.736, 0.736, 0.08, 12);
   band.translate(0, y, 0); tank.add(`rim-${y}`, band, "#e6e7e9");
}
const roof = new CylinderGeometry(0.15, 0.735, 0.48, 12);
roof.translate(0, 3.63, 0); tank.add("conical-roof", roof, "#e5e8ed", 0.1);
const cap = new CylinderGeometry(0.165, 0.165, 0.14, 12);
cap.translate(0, 3.94, 0); tank.add("roof-cap", cap, "#dce1e7");
for (const x of [-0.36, 0.36]) tank.box(`visor-upright-${x}`, [0.055, 1.69, 0.045], [x, 2.48, 0.635], "#ddd3c6");
for (const y of [1.68, 3.28]) tank.box(`visor-crossbar-${y}`, [0.76, 0.055, 0.045], [0, y, 0.635], "#ddd3c6");
for (let i = 1; i < 12; i++) {
   const theta = i * Math.PI / 6;
   tank.box(`panel-seam-${i}`, [0.014, 1.67, 0.014], [Math.sin(theta) * 0.723, 2.48, Math.cos(theta) * 0.723], "#bdc5ce");
}
// Outlet has its own world-size geometry; resizing the reservoir cannot thicken the pipe.
const collar = new CylinderGeometry(0.125 * SUPPLY_REFERENCE_SCALE, 0.125 * SUPPLY_REFERENCE_SCALE, 0.25 * SUPPLY_REFERENCE_SCALE, 8);
const outletHeight = 1.6 * SUPPLY_TANK_SCALE;
collar.translate(0, outletHeight - 0.04, 0);
export const SUPPLY_COLLAR_GEOMETRY = metalUVs(paintFacets(collar, metal));
const outletX = SUPPLY_CONTAINER_X - SUPPLY_TANK_X - (1.25 + SUPPLY_CONTAINER_EXTENSION / 2) * SUPPLY_CONTAINER_SCALE[0] + 0.03;
const pipe = new TubeGeometry(new CatmullRomCurve3([
   new Vector3(0, outletHeight - 0.06, 0), new Vector3(0.06, outletHeight - 0.2, 0),
   new Vector3(outletX * 0.55, 0.54, 0), new Vector3(outletX - 0.09, 0.42, 0),
   new Vector3(outletX, 0.29, 0), new Vector3(outletX, 0.47 * SUPPLY_CONTAINER_SCALE[1], 0),
], false, "centripetal"), 12, SUPPLY_PIPE_RADIUS, 6, false);
export const SUPPLY_PIPE_GEOMETRY = metalUVs(paintFacets(pipe, "#e2e6eb", 0.07));
export const TANK_MODEL = tank.finish("supply-tank-and-base", "User-supplied water/corn tank references");
TANK_MODEL.material.roughness = 0.84;
TANK_MODEL.material.side = DoubleSide;

const container = new PrimaryBuilder();
const containerLength = 2.8 + SUPPLY_CONTAINER_EXTENSION;
const containerEnds = [-1.35 - SUPPLY_CONTAINER_EXTENSION / 2, 1.35 + SUPPLY_CONTAINER_EXTENSION / 2];
container.box("container-floor", [containerLength, 0.1, 0.96], [0, 0.07, 0], wood);
for (const z of [-0.48, 0.48]) for (let row = 0; row < 3; row++) container.box(`side-board-${z}-${row}`, [containerLength, 0.17, 0.1], [0, 0.22 + row * 0.18, z], wood);
for (const x of containerEnds) for (let row = 0; row < 3; row++) container.box(`end-board-${x}-${row}`, [0.1, 0.17, 0.96], [x, 0.22 + row * 0.18, 0], wood);
for (const x of containerEnds) for (const z of [-0.48, 0.48]) {
   container.box(`corner-post-${x}-${z}`, [0.18, 0.72, 0.18], [x, 0.36, z], ENCLOSURE_WOOD_EDGE_COLOR);
   for (const y of [0.22, 0.53]) {
      const bolt = new CylinderGeometry(0.039, 0.039, 0.025, 6);
      bolt.rotateX(Math.PI / 2); bolt.translate(x, y, z + Math.sign(z) * 0.1);
      container.add(`container-bolt-${x}-${z}-${y}`, bolt, metal);
   }
}
export const CONTAINER_MODEL = container.finish("supply-container", "User-supplied wooden trough references");

/** Cache two surface batches so metal highlights never make timber look metallic. */
function surfaceGeometry(model: EnvironmentModel, isMetal: (name: string) => boolean, metallic: boolean) {
   const parts = (model.geometry.userData.parts as { name: string; start: number; count: number }[])
      .filter(part => isMetal(part.name) === metallic).map(part => {
         const geometry = new BufferGeometry();
         for (const name of ["position", "normal", "color"]) {
            const attribute = model.geometry.getAttribute(name);
            geometry.setAttribute(name, new Float32BufferAttribute(attribute.array.slice(part.start * 3, (part.start + part.count) * 3), 3));
         }
         if (metallic) {
            metalUVs(geometry);
         } else {
            // Follow each beam's longest axis: upright grain on posts, horizontal on boards.
            geometry.computeBoundingBox();
            const dimensions = geometry.boundingBox!.getSize(new Vector3()).toArray();
            const grainAxis = dimensions.indexOf(Math.max(...dimensions));
            const position = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
            const uv: number[] = [];
            for (let i = 0; i < position.count; i++) {
               const point = [position.getX(i), position.getY(i), position.getZ(i)];
               const faceNormal = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
               const crossAxis = [0, 1, 2].filter(axis => axis !== grainAxis).sort((a, b) => faceNormal[a] - faceNormal[b])[0];
               uv.push(point[grainAxis] * 1.2, point[crossAxis] * 2.6);
            }
            geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
         }
         return geometry;
      });
   const geometry = mergeGeometries(parts)!;
   parts.forEach(part => part.dispose());
   geometry.computeBoundingBox(); geometry.computeBoundingSphere();
   return geometry;
}
const tankMetal = (name: string) => !name.startsWith("leg-") && !name.startsWith("cross-rail-");
const containerMetal = (name: string) => name.startsWith("container-bolt-");
export const TANK_WOOD_GEOMETRY = surfaceGeometry(TANK_MODEL, tankMetal, false);
export const TANK_METAL_GEOMETRY = surfaceGeometry(TANK_MODEL, name => tankMetal(name) && !name.startsWith("support-bolt-"), true);
export const TANK_SUPPORT_METAL_GEOMETRY = surfaceGeometry(TANK_MODEL, name => name.startsWith("support-bolt-"), true);
export const TANK_VISOR_FRAME_GEOMETRY = surfaceGeometry(TANK_MODEL, name => name.startsWith("visor-"), true);
// Seat the reservoir's lower rim directly on the top of the timber rails.
export const TANK_REST_OFFSET = TANK_WOOD_GEOMETRY.boundingBox!.max.y - TANK_METAL_GEOMETRY.boundingBox!.min.y;
export const CONTAINER_WOOD_GEOMETRY = surfaceGeometry(CONTAINER_MODEL, containerMetal, false);
export const CONTAINER_METAL_GEOMETRY = surfaceGeometry(CONTAINER_MODEL, containerMetal, true);
export const SUPPLY_METAL_MATERIAL = new MeshPhysicalMaterial({ vertexColors: true, flatShading: true,
   metalness: 0.18, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.18, side: DoubleSide });

const metalMap = new TextureLoader().load(supplyMetalTextureUrl);
metalMap.colorSpace = SRGBColorSpace;
metalMap.wrapS = metalMap.wrapT = RepeatWrapping;
metalMap.anisotropy = 8;

/** Local reflection rig: broad sky and upright highlights read as separate metal sheets. */
function metalReflections() {
   const canvas = document.createElement("canvas");
   canvas.width = 512; canvas.height = 256;
   const context = canvas.getContext("2d")!;
   const sky = context.createLinearGradient(0, 0, 0, 256);
   sky.addColorStop(0, "#e8f3ff"); sky.addColorStop(0.45, "#aabccc");
   sky.addColorStop(0.52, "#596674"); sky.addColorStop(1, "#303742");
   context.fillStyle = sky; context.fillRect(0, 0, 512, 256);
   for (const [x, width] of [[28, 38], [176, 65], [354, 24]]) {
      const light = context.createLinearGradient(x, 0, x + width, 0);
      light.addColorStop(0, "rgba(255,255,255,0)"); light.addColorStop(0.4, "rgba(255,255,255,0.95)");
      light.addColorStop(0.6, "rgba(255,255,255,0.95)"); light.addColorStop(1, "rgba(255,255,255,0)");
      context.fillStyle = light; context.fillRect(x, 24, width, 155);
   }
   const texture = new CanvasTexture(canvas);
   texture.colorSpace = SRGBColorSpace;
   texture.mapping = EquirectangularReflectionMapping;
   return texture;
}
export const SUPPLY_TEXTURED_METAL_MATERIAL = new MeshPhysicalMaterial({ map: metalMap, vertexColors: true, flatShading: true,
   metalness: 0.95, roughness: 0.19, clearcoat: 0.35, clearcoatRoughness: 0.12,
   envMap: metalReflections(), envMapIntensity: 1, side: DoubleSide });
SUPPLY_TEXTURED_METAL_MATERIAL.userData.textureGroup = "supply-metal";

/** Directional oil-paint strokes, separate pigment/relief channels, shared by every beam. */
function paintedWoodMaps() {
   const width = 256, height = 128;
   const pigment = new Uint8Array(width * height * 4), relief = new Uint8Array(width * height * 4);
   for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const u = x / width * Math.PI * 2, v = y / height * Math.PI * 2;
      const stroke = Math.sin(v * 2 + Math.sin(u) * 0.7 + Math.sin(u * 3 + v) * 0.3);
      const fine = Math.sin(v * 6 + Math.sin(u * 2) * 0.45);
      const bristle = Math.sin(v * 13 + Math.sin(u * 4) * 0.22);
      const vein = Math.pow(Math.max(0, stroke), 7);
      const tone = 0.99 - vein * 0.035 + fine * 0.008 + bristle * 0.003;
      const offset = (y * width + x) * 4;
      pigment[offset] = Math.min(255, Math.round(tone * 255));
      pigment[offset + 1] = pigment[offset];
      pigment[offset + 2] = pigment[offset];
      pigment[offset + 3] = 255;
      const ridge = Math.round(128 + fine * 32 + bristle * 16 + stroke * 20);
      relief[offset] = relief[offset + 1] = relief[offset + 2] = ridge;
      relief[offset + 3] = 255;
   }
   const map = new DataTexture(pigment, width, height), bumpMap = new DataTexture(relief, width, height);
   for (const texture of [map, bumpMap]) {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.magFilter = LinearFilter;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
   }
   map.colorSpace = SRGBColorSpace;
   return { map, bumpMap };
}
export const SUPPLY_WOOD_MATERIAL = new MeshPhysicalMaterial({ ...paintedWoodMaps(), vertexColors: true, flatShading: true,
   roughness: 0.95, metalness: 0, clearcoat: 0, bumpScale: 0.002, side: DoubleSide });
SUPPLY_WOOD_MATERIAL.userData.woodSurface = "all";

export const VISOR_GEOMETRY = new CylinderGeometry(0.721, 0.721, 1.57, 2, 1, true, -Math.PI / 6, Math.PI / 3);
export const VISOR_MATERIAL = new MeshPhysicalMaterial({ color: "#e2f4ff", transparent: true, opacity: 0.1, depthWrite: false,
   roughness: 0.035, metalness: 0, ior: 1.5, specularIntensity: 1.8, clearcoat: 1, clearcoatRoughness: 0.02, side: DoubleSide });

export const KERNEL_GEOMETRY = new IcosahedronGeometry(1, 0);
export const KERNEL_MATERIAL = new MeshStandardMaterial({ color: "#ffffff", flatShading: true, roughness: 0.78 });
export const WATER_MATERIAL = createWaterMaterial();
export const TANK_WATER_MATERIAL = createWaterMaterial();
export const WATER_PUDDLE_GEOMETRY = paintFacets(new CircleGeometry(1, 24).rotateX(-Math.PI / 2), "#65c9ed", 0);
const waterDeepColor = "#297ccb", waterSurfaceColor = "#61c8f0";

/** Jittered vertices and mixed diagonals break up rows into irregular low-poly water facets. */
function waterGeometry(round: boolean) {
   const vertices: number[] = [];
   const triangle = (a: number[], b: number[], c: number[]) => vertices.push(...a, ...b, ...c);
   if (round) {
      for (let i = 0; i < 12; i++) {
         const a = i * Math.PI / 6, b = (i + 1) * Math.PI / 6;
         // The front inner face of the frame is at Z=0.6125; keep the liquid behind it.
         const p = [Math.sin(a) * 0.67, 1, Math.min(0.6, Math.cos(a) * 0.67)], q = [Math.sin(b) * 0.67, 1, Math.min(0.6, Math.cos(b) * 0.67)];
         triangle([0, 1, 0], p, q);
         triangle(p, [p[0], 0, p[2]], q); triangle(q, [p[0], 0, p[2]], [q[0], 0, q[2]]);
         triangle([0, 0, 0], [q[0], 0, q[2]], [p[0], 0, p[2]]);
      }
   } else {
      const halfLength = 1.25 + SUPPLY_CONTAINER_EXTENSION / 2;
      const columns = 26, rows = 4;
      const points = Array.from({ length: columns + 1 }, (_, x) => Array.from({ length: rows + 1 }, (_, z) => {
         const seed = x * 31 + z * 137;
         const jitterX = x === 0 || x === columns ? 0 : (seededNoise(seed + 13) - 0.5) * 0.8;
         const jitterZ = z === 0 || z === rows ? 0 : (seededNoise(seed + 57) - 0.5) * 0.8;
         return [-halfLength + (x + jitterX) * halfLength * 2 / columns, 1, -0.4 + (z + jitterZ) * 0.8 / rows];
      }));
      for (let x = 0; x < columns; x++) for (let z = 0; z < rows; z++) {
         const a = points[x][z], b = points[x + 1][z], c = points[x][z + 1], d = points[x + 1][z + 1];
         if (seededNoise(x * 17 + z * 53) > 0.5) {
            triangle(a, c, b); triangle(b, c, d);
         } else {
            triangle(a, c, d); triangle(a, d, b);
         }
      }
      for (const [a, b] of [[[-halfLength, -0.4], [-halfLength, 0.4]], [[-halfLength, 0.4], [halfLength, 0.4]], [[halfLength, 0.4], [halfLength, -0.4]], [[halfLength, -0.4], [-halfLength, -0.4]]]) {
         triangle([a[0], 1, a[1]], [a[0], 0, a[1]], [b[0], 1, b[1]]);
         triangle([b[0], 1, b[1]], [a[0], 0, a[1]], [b[0], 0, b[1]]);
      }
   }
   const geometry = new BufferGeometry(); geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
   if (round) {
      // Keep the reservoir smooth while sharing the trough's blue palette.
      geometry.computeVertexNormals();
      const positions = geometry.getAttribute("position"), normals = geometry.getAttribute("normal");
      const colors: number[] = [], deep = new Color(waterDeepColor), shallow = new Color(waterSurfaceColor), foam = new Color("#a8e0fa");
      for (let i = 0; i < positions.count; i++) {
         const x = positions.getX(i), z = positions.getZ(i);
         const phase = x * 5.2 + z * 8 + Math.sin(x * 1.8 - z * 3) * 0.65;
         const crest = Math.pow(Math.max(0, Math.cos(phase)), 18) * 0.48;
         const color = deep.clone().lerp(shallow, 0.95 + Math.sin(x * 1.4 + z * 3) * 0.04);
         if (normals.getY(i) > 0.5) color.lerp(foam, crest);
         colors.push(color.r, color.g, color.b);
      }
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      return geometry;
   }
   return paintFacets(geometry, waterDeepColor, 0.24, waterSurfaceColor);
}
export const TANK_WATER = waterGeometry(true);
export const CONTAINER_WATER = waterGeometry(false);
