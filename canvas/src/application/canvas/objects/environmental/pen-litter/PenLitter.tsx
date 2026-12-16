import type { ComponentProps } from "react";
import { useCanvasDebug } from "../../../development/debug/debugOptions";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, Vector3 } from "three";
import type { Scenario } from "../../../data/scenarioSchema";
import { footprint } from "../../../scene/config/editorPlacement";
import { DEFAULT_PEN_LITTER, resolveLitterZones } from "../../../scene/terrain/penLitter";
import { scenarioSurface } from "../../../scene/terrain/terrainSurface";
import { TILE_SIZE } from "../../../scene/terrain/terrain.types";

/** A raised quill, tapered vanes and serrated barbs, all in one reusable low-poly mesh. */
function featherGeometry() {
   const vertices: number[] = [], colors: number[] = [];
   const triangle = (a: number[], b: number[], c: number[], color: string) => {
      const tint = new Color(color);
      vertices.push(...a, ...b, ...c);
      for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
   };
   for (let i = 0; i < 10; i++) {
      const t = i / 10, next = (i + 1) / 10;
      const x = t - 0.5, nx = next - 0.5;
      const width = Math.sin(t * Math.PI) * 0.22, nw = Math.sin(next * Math.PI) * 0.22;
      for (const side of [-1, 1]) {
         const a = [x, 0.025, 0], b = [nx, 0.025, 0];
         const barb = [nx - 0.025, 0.005, side * nw * (side < 0 ? 0.8 : 1)];
         triangle(a, b, barb, i % 2 ? "#eee5d4" : "#fff5e6");
         triangle(a, barb, [x + 0.015, 0, side * width * (side < 0 ? 0.8 : 1)], "#d7cfbf");
      }
      triangle([x - 0.08, 0.03, -0.009], [nx, 0.03, 0], [x - 0.08, 0.03, 0.009], "#bca989");
   }
   const geometry = new BufferGeometry();
   geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
   geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
   geometry.computeVertexNormals();
   return geometry;
}

interface Piece { x: number; y: number; z: number; angle: number; length: number; color: string; normal: Vector3 }

function seededRandom(initial: number) {
   let seed = initial >>> 0;
   return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

function LitterInstances({ pieces, feathers }: { pieces: Piece[]; feathers: boolean }) {
   const ref = useRef<InstancedMesh>(null);
   const geometry = useMemo(() => feathers ? featherGeometry() : new BoxGeometry(1, 0.025, 0.035), [feathers]);
   const material = useMemo(() => new MeshStandardMaterial({ roughness: 0.95, vertexColors: feathers, flatShading: true, side: 2 }), [feathers]);
   useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
   useLayoutEffect(() => {
      const mesh = ref.current; if (!mesh) return;
      const dummy = new Object3D(), up = new Vector3(0, 1, 0), color = new Color();
      pieces.forEach((piece, i) => {
         dummy.position.set(piece.x, piece.y, piece.z);
         dummy.quaternion.setFromUnitVectors(up, piece.normal);
         dummy.rotateY(piece.angle);
         dummy.scale.set(piece.length, feathers ? piece.length : 0.45, feathers ? piece.length : 0.45);
         dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
         mesh.setColorAt(i, color.set(piece.color));
      });
      mesh.count = pieces.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
   }, [pieces, feathers]);
   return <instancedMesh ref={ref} args={[geometry, material, Math.max(1, pieces.length)]} receiveShadow raycast={() => {}} />;
}

function PenLitterContent({ scene }: { scene: Scenario }) {
   const pieces = useMemo(() => {
      const result: [Piece[], Piece[]] = [[], []];
      const settings = scene.penLitter ?? DEFAULT_PEN_LITTER;
      const zones = resolveLitterZones(scene);
      const blockers = scene.objects.filter(o => ["house", "nesting-box", "supply-system", "enclosure", "cube"].includes(o.object)).map(o => {
         const b = footprint(o); return { minX: o.position[0] + b.minX, maxX: o.position[0] + b.maxX, minZ: o.position[2] + b.minZ, maxZ: o.position[2] + b.maxZ };
      });
      for (const [key, enabled] of Object.entries(zones)) {
         if (!enabled) continue;
         const [ix, iz] = key.split(",").map(Number);
         for (let kind = 0; kind < 2; kind++) {
            // Independent per-tile streams keep existing pieces fixed when density or zones change.
            const random = seededRandom((ix * 73856093) ^ (iz * 19349663) ^ ((scene.seed ?? 1) * 83492791) ^ (kind * 2654435761));
            const amount = kind ? settings.feathers : settings.straw;
            const count = Math.floor(amount * (kind ? 2 : 80));
            // Fractional density is deterministic even for the sparse feather distribution.
            const total = count + (random() < amount * (kind ? 2 : 80) - count ? 1 : 0);
            const offset = seededRandom((ix * 19349663) ^ (iz * 73856093) ^ (scene.seed ?? 1));
            const shiftX = offset(), shiftZ = offset();
            // Fill tile seams continuously; only the outer painted boundary needs a stalk-length inset.
            const minX = -0.5 + (zones[`${ix - 1},${iz}`] ? 0 : 0.14), maxX = 0.5 - (zones[`${ix + 1},${iz}`] ? 0 : 0.14);
            const minZ = -0.5 + (zones[`${ix},${iz - 1}`] ? 0 : 0.14), maxZ = 0.5 - (zones[`${ix},${iz + 1}`] ? 0 : 0.14);
            for (let i = 0; i < total; i++) {
               // A low-discrepancy sequence spreads every density prefix evenly without random clumps.
               const u = kind ? random() : (shiftX + (i + 1) * 0.7548776662466927) % 1;
               const v = kind ? random() : (shiftZ + (i + 1) * 0.5698402909980532) % 1;
               const x = (ix + (kind ? (u - 0.5) * 0.65 : minX + u * (maxX - minX))) * TILE_SIZE;
               const z = (iz + (kind ? (v - 0.5) * 0.65 : minZ + v * (maxZ - minZ))) * TILE_SIZE;
               const angle = random() * Math.PI * 2, length = kind ? 0.3 + random() * 0.2 : 0.16 + random() * 0.22;
               const color = kind ? ["#ffffff", "#ddd4c7", "#e5cdb6"][Math.floor(random() * 3)] : ["#f6c546", "#ffd965", "#e5a62a"][Math.floor(random() * 3)];
               const surface = scenarioSurface(scene, x, z);
               if (!surface.supportsObjects || blockers.some(b => x > b.minX - 0.15 && x < b.maxX + 0.15 && z > b.minZ - 0.15 && z < b.maxZ + 0.15)) continue;
               const dx = scenarioSurface(scene, x + 0.02, z).height - surface.height;
               const dz = scenarioSurface(scene, x, z + 0.02).height - surface.height;
               result[kind].push({ x, y: surface.height + 0.025, z, angle, length, color, normal: new Vector3(-dx / 0.02, 1, -dz / 0.02).normalize() });
            }
         }
      }
      return result;
   }, [scene]);
   return <group><LitterInstances pieces={pieces[0]} feathers={false} /><LitterInstances pieces={pieces[1]} feathers /></group>;
}

export default function PenLitter(props: ComponentProps<typeof PenLitterContent>) {
   const debug = useCanvasDebug();
   return (!debug?.plainGround && !debug?.hiddenLayers.includes("environment") && !debug?.hiddenGroups.includes("pen-litter")) ? <PenLitterContent {...props} /> : null;
}
