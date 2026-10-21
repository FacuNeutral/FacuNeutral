import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferGeometry, Float32BufferAttribute, ShaderMaterial, Color } from "three";

/** One GPU point batch, bounded by the session's global point budget. */
export default function LoadingPoints({ positions, color = "#a855f7", size = 2, revealSeconds = 2, onRevealComplete }: { positions: Float32Array; color?: string; size?: number; revealSeconds?: number; onRevealComplete?: () => void }) {
   const geometry = useMemo(() => {
      const result = new BufferGeometry(); result.setAttribute("position", new Float32BufferAttribute(positions, 3)); return result;
   }, [positions]);
   const started = useRef<number | null>(null);
   const fullFrame = useRef(false), notified = useRef(false);
   useLayoutEffect(() => {
      started.current = null; fullFrame.current = false; notified.current = false;
   }, [positions, revealSeconds]);
   const material = useMemo(() => new ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { uReveal: { value: 0 }, uMinY: { value: Math.min(...Array.from(positions).filter((_, i) => i % 3 === 1)) }, uMaxY: { value: Math.max(...Array.from(positions).filter((_, i) => i % 3 === 1)) }, uTime: { value: 0 }, uColor: { value: new Color(color) }, uSize: { value: size } },
      vertexShader: `uniform float uTime; uniform float uSize; uniform float uMinY; uniform float uMaxY; varying float vGlow; varying float vHeight;
         void main() { vGlow = .55 + .45 * sin(uTime * 2.8 + position.x * 2.1 + position.z * 1.4);
         vHeight = (position.y - uMinY) / max(.001, uMaxY - uMinY);
         vec3 moved = position + .018 * vec3(sin(uTime * 1.4 + position.y * 3.), cos(uTime * 1.1 + position.z * 2.), sin(uTime * 1.3 + position.x * 2.));
         gl_PointSize = uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(moved, 1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uReveal; varying float vGlow; varying float vHeight;
         void main() { float r = length(gl_PointCoord - .5); if (r > .5) discard;
         float veil = smoothstep(1.0 - uReveal - .08, 1.0 - uReveal, vHeight);
         gl_FragColor = vec4(uColor, veil * vGlow * (1.0 - smoothstep(.25, .5, r)));
         #include <colorspace_fragment>
         }`,
   }), [color, size, positions]);
   useFrame(({ clock, gl }) => {
      // Notify only after a frame with the fully revealed cloud has actually rendered.
      if (fullFrame.current && !notified.current) { notified.current = true; onRevealComplete?.(); }
      started.current ??= clock.elapsedTime;
      const reveal = revealSeconds <= 0 ? 1.1 : Math.min(1.1, (clock.elapsedTime - started.current) / revealSeconds * 1.1);
      material.uniforms.uReveal.value = reveal;
      material.uniforms.uTime.value = clock.elapsedTime;
      material.uniforms.uSize.value = size * gl.getPixelRatio();
      fullFrame.current = reveal >= 1.1;
   });
   useEffect(() => () => geometry.dispose(), [geometry]);
   useEffect(() => () => material.dispose(), [material]);
   return <points name="loading-preview-points" geometry={geometry} material={material} frustumCulled={false} raycast={() => null} renderOrder={20} />;
}
