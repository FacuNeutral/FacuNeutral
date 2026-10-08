//* @type Fragment
//* @context Canvas
//* @utility Very soft linear fog for rainy weather, positioned from the camera distance so only the far side of the scene fades slightly.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Fog } from "three";

export default function RainFog({ color, opacity, size }: { color: string; opacity: number; size: number }) {
   const fog = useRef<Fog>(null);

   useFrame(({ camera }) => {
      if (!fog.current) return;
      // The camera is orthographic, so fog depends only on the distance to the scene center.
      const near = camera.position.length() - size * 2.4;
      fog.current.near = near;
      // Fog is ~55% of `opacity` at the near edge of the scene and 100% at the far edge, so the depth difference stays gentle.
      fog.current.far = near + (size * 3.1) / Math.max(0.05, opacity);
   });

   return <fog ref={fog} attach="fog" args={[color, 1, 100]} />;
}

