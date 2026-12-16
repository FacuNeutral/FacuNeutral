//* @type Fragment
//* @context Canvas
//* @utility Cubo giratorio de prueba para validar render, luces y loop de frames de Three.js.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Mesh } from "three";

export default function TestCube() {
   const meshRef = useRef<Mesh>(null);

   useFrame((_, delta) => {
      if (meshRef.current) meshRef.current.rotation.y += delta * 0.8;
   });

   return (
      <mesh ref={meshRef} position={[0, 0.5, 0]}>
         <boxGeometry args={[1, 1, 1]} />
         <meshStandardMaterial color="#f59e0b" />
      </mesh>
   );
}
