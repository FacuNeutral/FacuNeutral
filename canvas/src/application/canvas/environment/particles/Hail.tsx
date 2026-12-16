import type { SmoothedWeather } from "../weather/useWeatherTransition";
/* eslint-disable react-hooks/immutability -- Three.js uniforms and particle simulation buffers are intentionally mutated inside the frame loop. */
import type { ComponentProps } from "react";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Hail stones in one instanced draw call: they fall at random spots over any ground except enclosures and hand-painted red zones (violet zones restrict hail to themselves), bounce a little and vanish 5 seconds after landing. A fixed pool caps the count.

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from "three";
import type { Scenario } from "../../data/scenarioSchema";
import { footprint } from "../../scene/config/editorPlacement";
import { sceneBounds } from "../../scene/terrain/sceneBounds";
import { TILE_SIZE } from "../../scene/terrain/terrain.types";
import { objectTerrainSupport, scenarioSurface } from "../../scene/terrain/terrainSurface";
import { objectSlot } from "../../scene/config/editorPlacement";
import { sandboxScale } from "../../scene/config/sandboxSizing";
import { CROP_COVER_LAYOUTS, resolveCoverLifts, sheetProfile } from "../../objects/primary/crop-cover/CropCover.types";

export const MAX_HAIL_STONES = 260;
const GRAVITY = 16;
const SPAWN_HEIGHT = 9;
/** Seconds a stone stays on the ground after its first impact. */
const LIFETIME_AFTER_LANDING = 5;
const FADE_SECONDS = 0.5;
/** Seconds a stone takes to sink out of sight in water. */
const SINK_SECONDS = 0.9;
/** Constant sinking speed, much slower than the fall, so it reads as entering the water. */
const SINK_SPEED = 0.9;
const MAX_BOUNCES = 3;
const SLIDE_ACCEL = 3;
const SLIDE_EXIT_SPEED = 1;
/** Objects whose footprint receives no hail. */
const SHELTERED = new Set(["enclosure"]);

interface Stone {
   active: boolean;
   x: number; y: number; z: number;
   vx: number; vy: number; vz: number;
   size: number;
   bounces: number;
   /** Seconds since the first impact; negative while still falling. */
   resting: number;
   spin: number;
   /** True once the stone hit water: it stops bouncing and sinks quickly. */
   sinking: boolean;
   /** Sheet the stone is sliding on, if any. */
   sheet: Cover | null;
   /** Sheet the stone slid off; it keeps drifting away from it. */
   fromSheet: Cover | null;
   slide: number;
}

export interface HailProps {
   weather?: SmoothedWeather;
   scene: Scenario;
   /** 0–1 fade used while hail starts or stops. */
   amount?: number;
}

const newStone = (): Stone => ({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.06, bounces: 0, resting: -1, spin: 0, sinking: false, sheet: null, fromSheet: null, slide: 0 });

/** A closed crop-cover sheet: a sloped rectangle that deflects hail toward its free edge. */
interface Cover {
   x: number; y: number; z: number;
   cos: number; sin: number; scale: number;
   length: number; width: number;
   /** Local sheet heights at the roller (+z) and the free edge (-z). */
   top: number; far: number;
   /** World direction of the downhill slope. */
   downX: number; downZ: number;
}

function coverLocal(c: Cover, x: number, z: number) {
   const dx = x - c.x, dz = z - c.z;
   const lx = (dx * c.cos - dz * c.sin) / c.scale, lz = (dx * c.sin + dz * c.cos) / c.scale;
   return { x: lx, z: lz, inside: Math.abs(lx) <= c.length / 2 && Math.abs(lz) <= c.width / 2 };
}

const coverHeight = (c: Cover, lz: number) => c.y + c.scale * (c.far + (c.top - c.far) * ((lz + c.width / 2) / c.width));

function HailContent({ scene, amount = 1, weather }: HailProps) {
   const mesh = useRef<InstancedMesh>(null);
   const dummy = useMemo(() => new Object3D(), []);
   const stones = useMemo(() => Array.from({ length: MAX_HAIL_STONES }, newStone), []);
   const geometry = useMemo(() => new IcosahedronGeometry(1, 0), []);
   const material = useMemo(() => new MeshStandardMaterial({ color: "#eef6fb", roughness: 0.35, metalness: 0, flatShading: true }), []);
   const spawnDebt = useRef(0);
   const warmed = useRef(false);
   useEffect(() => () => geometry.dispose(), [geometry]);
   useEffect(() => () => material.dispose(), [material]);

   const shelters = useMemo(() => scene.objects.filter((o) => SHELTERED.has(o.object)).map((o) => {
      const f = footprint(o);
      return { minX: o.position[0] + f.minX, maxX: o.position[0] + f.maxX, minZ: o.position[2] + f.minZ, maxZ: o.position[2] + f.maxZ };
   }), [scene.objects]);

   // Crop covers close while it hails, so each one is treated as a fully covering sheet.
   const covers = useMemo<Cover[]>(() => scene.objects.filter((o) => o.object === "crop-cover").map((o) => {
      const layout = CROP_COVER_LAYOUTS[o.variant === "garden" ? "garden" : "bed"];
      const { lift, edge } = resolveCoverLifts(o.variant === "garden" ? "garden" : "bed", o.rollerLift, o.edgeLift);
      const { points } = sheetProfile(1, 2, layout.width, layout.railHeight, lift, edge);
      const theta = o.rotation * Math.PI / 180;
      return {
         x: o.position[0], y: o.position[1] + objectTerrainSupport(scene, o).height, z: o.position[2],
         cos: Math.cos(theta), sin: Math.sin(theta), scale: sandboxScale(objectSlot(o)),
         length: layout.length, width: layout.width, top: points[0][1], far: points[1][1],
         downX: -Math.sin(theta), downZ: -Math.cos(theta),
      };
   }), [scene]);

   const bounds = sceneBounds(scene);
   const zones = scene.hailZones;
   // Painted violet cells restrict hail to themselves; painted red cells never get any.
   const allowCells = useMemo(() => Object.entries(zones ?? {}).filter(([, zone]) => zone === "allow").map(([key]) => key.split(",").map(Number)), [zones]);
   // A stone may land on any present cell that is outside the sheltered footprints.
   const groundAt = (x: number, z: number) => {
      const key = `${Math.round(x / TILE_SIZE)},${Math.round(z / TILE_SIZE)}`, zone = zones?.[key];
      if (zone === "block" || (allowCells.length > 0 && zone !== "allow")) return null;
      if (zone !== "allow" && shelters.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ)) return null;
      const surface = scenarioSurface(scene, x, z);
      if (!surface.present) return null;
      const water = surface.waterLevel !== undefined && surface.height < surface.waterLevel;
      return { height: water ? surface.waterLevel! : surface.height, water };
   };

   useFrame((_, rawDelta) => {
      const instanced = mesh.current;
      if (!instanced) return;
      const strength = weather?.hailAmount ?? amount;
      instanced.visible = strength > 0 || !warmed.current;
      if (strength === 0) {
         spawnDebt.current = 0;
         for (const stone of stones) stone.active = false;
         if (warmed.current) return;
      }
      warmed.current = true;
      const delta = Math.min(rawDelta, 0.05);
      const area = (bounds.maxX - bounds.minX + 1) * (bounds.maxZ - bounds.minZ + 1) * TILE_SIZE * TILE_SIZE;
      spawnDebt.current += Math.min(50, Math.max(8, area * 0.05)) * strength * delta;

      for (const s of stones) {
         if (!s.active) {
            if (spawnDebt.current < 1) continue;
            const picked = allowCells.length ? allowCells[Math.floor(Math.random() * allowCells.length)] : null;
            const x = picked ? (picked[0] - 0.5 + Math.random()) * TILE_SIZE : (bounds.minX - 0.5 + Math.random() * (bounds.maxX - bounds.minX + 1)) * TILE_SIZE;
            const z = picked ? (picked[1] - 0.5 + Math.random()) * TILE_SIZE : (bounds.minZ - 0.5 + Math.random() * (bounds.maxZ - bounds.minZ + 1)) * TILE_SIZE;
            spawnDebt.current -= 1;
            if (groundAt(x, z) === null) continue;
            Object.assign(s, { active: true, x, z, y: SPAWN_HEIGHT * (0.7 + Math.random() * 0.5), vx: (Math.random() - 0.5) * 0.4, vy: -(5 + Math.random() * 4), vz: (Math.random() - 0.5) * 0.4, size: 0.045 + Math.random() * 0.05, bounces: 0, resting: -1, spin: Math.random() * 6, sinking: false, sheet: null, fromSheet: null, slide: 0 });
            continue;
         }
         if (s.sheet) {
            const c = s.sheet;
            s.slide += SLIDE_ACCEL * delta;
            s.vx = c.downX * s.slide; s.vz = c.downZ * s.slide; s.vy = 0;
            s.x += s.vx * delta; s.z += s.vz * delta;
            const local = coverLocal(c, s.x, s.z);
            if (local.inside) { s.y = coverHeight(c, local.z) + s.size; continue; }
            // Leaves the sheet edge with outward speed so it lands beside the bed, never inside it.
            s.sheet = null; s.vy = -0.5;
            s.vx = c.downX * Math.max(s.slide, SLIDE_EXIT_SPEED); s.vz = c.downZ * Math.max(s.slide, SLIDE_EXIT_SPEED);
            s.fromSheet = c;
         }
         if (!s.sinking) s.vy -= GRAVITY * delta;
         s.x += s.vx * delta; s.y += s.vy * delta; s.z += s.vz * delta;
         if (!s.sinking && !s.fromSheet && s.vy < 0) {
            const c = covers.find((cover) => { const l = coverLocal(cover, s.x, s.z); return l.inside && s.y <= coverHeight(cover, l.z) + s.size; });
            if (c) {
               s.y = coverHeight(c, coverLocal(c, s.x, s.z).z) + s.size;
               if (s.bounces < MAX_BOUNCES && Math.abs(s.vy) > 0.8) {
                  s.vy = -s.vy * (0.3 + Math.random() * 0.2);
                  s.vx = c.downX * 0.5 + (Math.random() - 0.5) * 0.3; s.vz = c.downZ * 0.5 + (Math.random() - 0.5) * 0.3;
                  s.bounces++;
               } else { s.sheet = c; s.slide = 0.4; s.vy = 0; }
               continue;
            }
         }
         const ground = groundAt(s.x, s.z);
         if (ground === null) { s.active = false; continue; }
         if (s.sinking) {
            s.resting += delta;
            if (s.resting >= SINK_SECONDS) s.active = false;
            continue;
         }
         if (s.y <= ground.height + s.size) {
            if (ground.water) { Object.assign(s, { sinking: true, resting: 0, vx: 0, vz: 0, vy: -SINK_SPEED }); continue; }
            s.y = ground.height + s.size;
            if (s.resting < 0) s.resting = 0;
            if (s.bounces < MAX_BOUNCES && Math.abs(s.vy) > 0.8) {
               s.vy = -s.vy * (0.25 + Math.random() * 0.3);
               const angle = Math.random() * Math.PI * 2, drift = Math.random() * 0.9;
               // Stones that slid off a sheet keep moving away from the bed.
               const away = s.fromSheet;
               s.vx = away ? away.downX * (0.4 + drift) : Math.cos(angle) * drift; s.vz = away ? away.downZ * (0.4 + drift) : Math.sin(angle) * drift;
               s.bounces++;
            } else { s.vy = 0; s.vx *= 0.8; s.vz *= 0.8; }
         }
         if (s.resting >= 0) {
            s.resting += delta;
            if (s.resting >= LIFETIME_AFTER_LANDING) { s.active = false; continue; }
         }
      }
      spawnDebt.current = Math.min(spawnDebt.current, 3);

      stones.forEach((s, i) => {
         if (!s.active) { dummy.scale.setScalar(0); dummy.position.set(0, -100, 0); }
         else {
            const fade = s.sinking ? 1 - (s.resting / SINK_SECONDS) ** 2 : s.resting < 0 ? 1 : Math.min(1, (LIFETIME_AFTER_LANDING - s.resting) / FADE_SECONDS);
            dummy.position.set(s.x, s.y, s.z);
            dummy.rotation.set(s.spin + s.y, s.spin * 2, s.spin);
            dummy.scale.setScalar(s.size * Math.max(0.01, fade));
         }
         dummy.updateMatrix();
         instanced.setMatrixAt(i, dummy.matrix);
      });
      instanced.instanceMatrix.needsUpdate = true;
   });

   return <instancedMesh ref={mesh} args={[geometry, material, MAX_HAIL_STONES]} frustumCulled={false} castShadow={false} receiveShadow={false} raycast={() => null} />;
}

export default function Hail(props: ComponentProps<typeof HailContent>) {
   const debug = useCanvasDebug();
   return debugEffectEnabled(debug, "hail") ? <HailContent {...props} /> : null;
}
