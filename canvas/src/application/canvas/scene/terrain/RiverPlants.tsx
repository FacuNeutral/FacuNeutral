import { useCanvasDebug } from "../../development/debug/debugOptions";
import { useLayoutEffect, useMemo, useRef } from "react";
import { BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, Float32BufferAttribute, InstancedMesh, LinearFilter, MeshStandardMaterial, Object3D, RGBAFormat, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { TerrainProps } from "./Terrain";
import { TILE_SIZE } from "./terrain.types";
import { cellSurfaceHeight } from "./terrainSurface";
import { bankGrassGeometry, bankGrassMaterial } from "../../objects/environmental/grass-tuft/bankGrass";
import { tintGrassDecoration } from "../../state/terrainTextureTuning";

const padShape = new Shape();
padShape.moveTo(0, 0);
for (let i = 0; i <= 10; i++) {
   const angle = 0.24 + i / 10 * (Math.PI * 2 - 0.48);
   padShape.lineTo(Math.cos(angle) * 0.18, Math.sin(angle) * 0.18);
}
padShape.closePath();
const pad = new ShapeGeometry(padShape); pad.rotateX(-Math.PI / 2);
const roundPad = new CircleGeometry(0.18, 12); roundPad.rotateX(-Math.PI / 2);
const weedShape = new Shape();
for (let i = 0; i <= 24; i++) {
   const a = i / 24 * Math.PI * 2, r = i % 2 ? 0.08 : 0.22;
   if (i === 0) weedShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
   else weedShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
}
weedShape.closePath();
const weed = new ShapeGeometry(weedShape); weed.rotateX(-Math.PI / 2);
const weedVertices = weed.getAttribute("position");
for (let i = 0; i < weedVertices.count; i++) {
   const radius = Math.hypot(weedVertices.getX(i), weedVertices.getZ(i));
   weedVertices.setY(i, radius < 0.1 ? 0.045 : 0.008);
}
weed.computeVertexNormals();
// Original procedural leaf texture: soft mottling, radial veins and fine branching.
const textureSize = 128, pixels = new Uint8Array(textureSize * textureSize * 4);
for (let y = 0; y < textureSize; y++) for (let x = 0; x < textureSize; x++) {
   const u = (x + 0.5) / textureSize * 2 - 1, v = (y + 0.5) / textureSize * 2 - 1;
   const r = Math.hypot(u, v), a = Math.atan2(v, u);
   const vein = Math.abs(Math.sin(a * 6 + Math.sin(r * 9) * 0.12));
   const branches = Math.abs(Math.sin(r * 48 + a * 8));
   const grain = Math.sin(x * 2.7 + y * 4.3) * Math.sin(x * 0.73 - y * 0.91);
   const tone = 238 + 7 * Math.sin(u * 15 + Math.cos(v * 11)) + grain * 4 - r * 13
      - (vein < 0.035 && r > 0.12 ? 46 : 0) - (branches < 0.045 && vein < 0.4 ? 17 : 0);
   const i = (y * textureSize + x) * 4;
   pixels[i] = tone * 0.97; pixels[i + 1] = tone; pixels[i + 2] = tone * 0.87; pixels[i + 3] = 255;
}
const leafTexture = new DataTexture(pixels, textureSize, textureSize, RGBAFormat);
leafTexture.colorSpace = SRGBColorSpace; leafTexture.magFilter = leafTexture.minFilter = LinearFilter; leafTexture.needsUpdate = true;
for (const geometry of [pad, roundPad, weed]) {
   const vertices = geometry.getAttribute("position"), uv: number[] = [];
   for (let i = 0; i < vertices.count; i++) uv.push(vertices.getX(i) / 0.44 + 0.5, vertices.getZ(i) / 0.44 + 0.5);
   geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
}
const weedMaterial = new MeshStandardMaterial({ color: "#7caa47", map: leafTexture, roughness: 0.85, side: DoubleSide });
const padMaterial = new MeshStandardMaterial({ color: "#bdcf28", map: leafTexture, roughness: 0.78, side: DoubleSide });
function ornament(flower: boolean) {
   const parts: BufferGeometry[] = [];
   function part(g: BufferGeometry, color: string, position: number[], scale: number[], angle = 0) {
      g.scale(scale[0], scale[1], scale[2]); g.rotateY(angle); g.translate(position[0], position[1], position[2]);
      const flat = g.index ? g.toNonIndexed() : g;
      if (flat !== g) g.dispose();
      const c = new Color(color), colors: number[] = [];
      for (let i = 0; i < flat.getAttribute("position").count; i++) colors.push(c.r, c.g, c.b);
      flat.setAttribute("color", new Float32BufferAttribute(colors, 3)); parts.push(flat);
   }
   part(new CylinderGeometry(1, 1, 1, 5), "#628b35", [0, 0.022, 0], [0.005, 0.044, 0.005]);
   if (flower) {
      for (let i = 0; i < 7; i++) {
         const a = i / 7 * Math.PI * 2;
         part(new SphereGeometry(1, 6, 4), i % 2 ? "#fffdf0" : "#e6eddb", [Math.cos(a) * 0.032, 0.045, Math.sin(a) * 0.032], [0.028, 0.009, 0.011], -a);
      }
      part(new SphereGeometry(1, 7, 4), "#96b94a", [0, 0.054, 0], [0.013, 0.011, 0.013]);
   } else {
      part(new ConeGeometry(1, 1, 6), "#78a743", [0, 0.06, 0], [0.018, 0.045, 0.018]);
      part(new SphereGeometry(1, 6, 4), "#a5c764", [0, 0.077, 0], [0.01, 0.008, 0.01]);
   }
   const g = mergeGeometries(parts)!; parts.forEach(p => p.dispose()); return g;
}
const flowerGeometry = ornament(true), pistilGeometry = ornament(false);
const ornamentMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const reedMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide });
[weedMaterial, padMaterial, reedMaterial].forEach(material => tintGrassDecoration(material, true, true));
const reed = new BufferGeometry();
const positions: number[] = [], colors: number[] = [];
function triangle(points: number[][], hex: string) {
   const c = new Color(hex);
   for (const p of points) { positions.push(...p); colors.push(c.r,c.g,c.b); }
}
for (let i = 0; i < 7; i++) {
   const a = i * 2.4, dx = Math.cos(a), dz = Math.sin(a), h = 0.4 + (i % 3) * 0.13;
   const left = [-dz*0.025,0,dx*0.025], right = [dz*0.025,0,-dx*0.025], tip = [dx*0.18,h,dz*0.18];
   triangle([left,right,tip], i % 2 ? "#327936" : "#518d2e");
   if (i % 2 === 0) {
      const x = dx*0.04, z = dz*0.04;
      triangle([[x-0.013,0,z],[x+0.013,0,z],[x+0.013,h+0.15,z]],"#7e962c");
      triangle([[x-0.013,0,z],[x+0.013,h+0.15,z],[x-0.013,h+0.15,z]],"#7e962c");
      triangle([[x-0.027,h,z],[x+0.027,h,z],[x,h+0.2,z]],"#efb928");
   }
}
reed.setAttribute("position", new Float32BufferAttribute(positions,3));
reed.setAttribute("color", new Float32BufferAttribute(colors,3)); reed.computeVertexNormals();
export type WaterPlant = { x: number; y: number; z: number; size: number; angle: number };
type Plant = WaterPlant;

/** Reeds belong to the waterline, never to the elevated inland portion of a bank. */
export function isCoastalReed(cell: Parameters<typeof cellSurfaceHeight>[0], u: number, v: number) {
   if (cell?.waterLevel === undefined) return false;
   const height = cellSurfaceHeight(cell, u, v, 0);
   if (height <= cell.waterLevel || height >= cell.waterLevel + 0.12) return false;
   return [[-0.12, 0], [0.12, 0], [0, -0.12], [0, 0.12]].some(([du, dv]) =>
      cellSurfaceHeight(cell, u + du, v + dv, 0) < cell.waterLevel!);
}
function Batch({ plants, variant = "cut" }: { plants: Plant[]; variant?: "cut" | "round" | "weed" | "reeds" | "flower" | "pistil" | "grass" }) {
   const ref = useRef<InstancedMesh>(null);
   useLayoutEffect(() => {
      const mesh = ref.current; if (!mesh) return;
      const o = new Object3D();
      plants.forEach((p,i) => { o.position.set(p.x,p.y,p.z); o.rotation.y=p.angle; o.scale.setScalar(p.size); o.updateMatrix(); mesh.setMatrixAt(i,o.matrix); });
      mesh.instanceMatrix.needsUpdate=true; mesh.computeBoundingSphere();
   },[plants]);
   const geometries = { cut: pad, round: roundPad, weed, reeds: reed, flower: flowerGeometry, pistil: pistilGeometry, grass: bankGrassGeometry };
   const material = variant === "grass" ? bankGrassMaterial : variant === "reeds" ? reedMaterial : variant === "weed" ? weedMaterial : variant === "flower" || variant === "pistil" ? ornamentMaterial : padMaterial;
   return <instancedMesh name={`water-plants-${variant}`} key={plants.length} ref={ref} args={[geometries[variant], material, plants.length]} dispose={null} castShadow={false} receiveShadow={false} />;
}

/** Bank plants are derived from the edited terrain, so they never float over removed cells. */
export default function RiverPlants({ tiles, cellAt, includeCell, platforms = [] }: Pick<TerrainProps,"tiles" | "cellAt" | "includeCell"> & { platforms?: WaterPlant[] }) {
   const debug = useCanvasDebug();
   const plants = useMemo(() => {
      const reeds: Plant[] = [], grass: Plant[] = [], pads: Plant[] = [], rounds: Plant[] = [], weeds: Plant[] = [], start = -Math.floor(tiles/2);
      for (let z=start; z<start+tiles; z++) for (let x=start; x<start+tiles; x++) {
         const cell=cellAt?.(x,z); if (cell?.present===false || cell?.waterLevel===undefined || (includeCell && !includeCell(x,z))) continue;
         for (let i=0;i<4;i++) {
            const n=Math.sin(x*127.1+z*311.7+i*73.3)*43758.5453, random=n-Math.floor(n);
            const u=(i%2)*0.5+0.15, v=Math.floor(i/2)*0.5+0.15, h=cellSurfaceHeight(cell,u,v,0);
            const p={x:(x+u-0.5)*TILE_SIZE,y:Math.max(h,cell.waterLevel)+0.025,z:(z+v-0.5)*TILE_SIZE,size:0.8+random*0.6,angle:random*Math.PI*2};
            if (isCoastalReed(cell,u,v) && random>0.8) reeds.push(p);
            else if (h<cell.waterLevel && random>0.93 && platforms.every(f => Math.hypot(f.x-p.x,f.z-p.z)>0.55)) {
               (random > 0.98 ? weeds : random > 0.955 ? rounds : pads).push(p);
            }
         }
         // Probe the narrow dry bank independently; aquatic samples sit farther out in the water.
         for (let i = 0; i < 16; i++) {
            const u = (i % 4 + 0.5) / 4, v = (Math.floor(i / 4) + 0.5) / 4;
            const h = cellSurfaceHeight(cell, u, v, 0);
            const n = Math.sin(x * 53 + z * 97 + i * 31) * 43758.5453, r = n - Math.floor(n);
            if (h <= cell.waterLevel + 0.06 || h >= cell.waterLevel + 0.23 || r < 0.55
               || (cell.path?.[Math.round(v * 4) * 5 + Math.round(u * 4)] ?? 0) > 0.3) continue;
            grass.push({ x: (x + u - 0.5) * TILE_SIZE, y: h + 0.012, z: (z + v - 0.5) * TILE_SIZE,
               size: 0.8 + r * 0.4, angle: r * Math.PI * 2 });
         }
      }
      const decorated = [...pads, ...rounds, ...weeds];
      const flowers = decorated.filter(p => Math.sin(p.angle * 31) > 0.55);
      const pistils = decorated.filter(p => Math.sin(p.angle * 31) < -0.6);
      return {reeds,grass,pads: [...pads, ...platforms],rounds,weeds,flowers,pistils};
   },[tiles,cellAt,includeCell,platforms]);
   return <group name="river-plants">{!debug?.hideBorders && <Batch plants={plants.reeds} variant="reeds" />}<Batch plants={plants.pads} /><Batch plants={plants.rounds} variant="round" /><Batch plants={plants.weeds} variant="weed" />
      {!debug?.hideBorders && !debug?.plainGround && <Batch plants={plants.grass} variant="grass" />}<Batch plants={plants.flowers} variant="flower" /><Batch plants={plants.pistils} variant="pistil" /></group>;
}
