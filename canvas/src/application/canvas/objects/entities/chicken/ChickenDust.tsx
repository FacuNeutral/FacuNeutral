//* @type Component
//* @context Canvas
//* @utility Dirt particles kicked up from the ground at every jump of the flap animation. Local origin at the feet.

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, MeshStandardMaterial, type Mesh } from "three";

import { BIRD_FLAP_RATE } from "../../../shared/birdAnimation";
export const FLAP_RATE = BIRD_FLAP_RATE;

const COUNT = 14;
const LIFETIME = 0.55;
const GEOMETRY = new BoxGeometry(1, 1, 1);
const MATERIAL = new MeshStandardMaterial({ color: "#8a6a45", flatShading: true, transparent: true });

type Particle = { vx: number; vy: number; vz: number; size: number; age: number };

const spawn = (): Particle => {
   const angle = Math.random() * Math.PI * 2;
   const speed = 0.35 + Math.random() * 0.45;
   return { vx: Math.cos(angle) * speed, vy: 0.9 + Math.random() * 0.9, vz: Math.sin(angle) * speed, size: 0.04 + Math.random() * 0.05, age: 0 };
};

export default function ChickenDust() {
   const meshes = useRef<(Mesh | null)[]>([]);
   const particles = useMemo<Particle[]>(() => Array.from({ length: COUNT }, () => ({ ...spawn(), age: LIFETIME })), []);
   const clock = useRef(0);
   const lastPhase = useRef(1);

   useFrame((_, delta) => {
      clock.current += delta;
      const phase = (clock.current * FLAP_RATE) % 1;
      // New burst each time the cycle wraps (take-off).
      if (phase < lastPhase.current) {
         particles.forEach((p, i) => {
            if (p.age >= LIFETIME) particles[i] = spawn();
         });
      }
      lastPhase.current = phase;

      particles.forEach((p, i) => {
         const mesh = meshes.current[i];
         if (!mesh) return;
         p.age += delta;
         if (p.age >= LIFETIME) {
            mesh.visible = false;
            return;
         }
         const life = p.age / LIFETIME;
         mesh.visible = true;
         mesh.position.set(p.vx * p.age, Math.max(0.02, p.vy * p.age - 2.6 * p.age * p.age), p.vz * p.age);
         mesh.scale.setScalar(p.size * (1 - life * 0.6));
         mesh.rotation.set(p.age * 6, p.age * 4, 0);
         MATERIAL.opacity = 0.9;
      });
   });

   return (
      <group name="dust">
         {particles.map((_, i) => (
            <mesh key={i} ref={(m) => void (meshes.current[i] = m)} geometry={GEOMETRY} material={MATERIAL} visible={false} />
         ))}
      </group>
   );
}
