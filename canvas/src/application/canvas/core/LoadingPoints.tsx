import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferGeometry, Float32BufferAttribute, ShaderMaterial, Color } from "three";

/** One GPU point batch, bounded by the session's global point budget. */
export default function LoadingPoints({ positions, color = "#bdeaff", size = 2 }: { positions: Float32Array; color?: string; size?: number }) {
   const geometry = useMemo(() => {
      const result = new BufferGeometry(); result.setAttribute("position", new Float32BufferAttribute(positions, 3)); return result;
   }, [positions]);
   const material = useMemo(() => new ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { uTime: { value: 0 }, uColor: { value: new Color(color) }, uSize: { value: size } },
      vertexShader: `uniform float uTime; uniform float uSize; varying float vGlow;
         void main() { vGlow = .55 + .45 * sin(uTime * 2.8 + position.x * 2.1 + position.z * 1.4);
         gl_PointSize = uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uColor; varying float vGlow;
         void main() { float r = length(gl_PointCoord - .5); if (r > .5) discard;
         gl_FragColor = vec4(uColor, vGlow * (1.0 - smoothstep(.25, .5, r)));
         #include <colorspace_fragment>
         }`,
   }), [color, size]);
   // eslint-disable-next-line react-hooks/immutability -- Three.js shader uniforms are mutable frame state.
   useFrame(({ clock, gl }) => { material.uniforms.uTime.value = clock.elapsedTime; material.uniforms.uSize.value = size * gl.getPixelRatio(); });
   useEffect(() => () => geometry.dispose(), [geometry]);
   useEffect(() => () => material.dispose(), [material]);
   return <points name="loading-preview-points" geometry={geometry} material={material} frustumCulled={false} raycast={() => null} renderOrder={20} />;
}
