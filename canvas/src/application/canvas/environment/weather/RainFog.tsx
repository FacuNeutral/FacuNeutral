import type { ComponentProps } from "react";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Fragment
//* @context Canvas
//* @utility Very soft linear fog for rainy weather, positioned from the camera distance so only the far side of the scene fades slightly.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Fog } from "three";

function RainFogContent({ color, opacity, size }: { color: string; opacity: number; size: number }) {
   const fog = useRef<Fog>(null);

   useFrame(({ camera }) => {
      if (!fog.current) return;
      // The camera is orthographic, so fog depends only on the distance to the scene center.
      const near = Math.max(0, camera.position.length() - size * 0.75);
      fog.current.near = near;
      // Keep the foreground clear and preserve contrast even at maximum intensity.
      fog.current.far = near + (size * 5) / Math.max(0.001, opacity);
   });

   return <fog ref={fog} attach="fog" args={[color, 1, 100]} />;
}


export default function RainFog(props: ComponentProps<typeof RainFogContent>) {
   const debug = useCanvasDebug();
   return debugEffectEnabled(debug, "fog") ? <RainFogContent {...props} /> : null;
}
