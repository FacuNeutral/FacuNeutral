/* eslint-disable react-hooks/immutability -- Own shader uniforms are animated by the render loop. */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { AdditiveBlending, DoubleSide, ShaderMaterial, type Group } from "three";
import type { RefObject } from "react";

export default function HouseFire({ strength, reveal }: { strength: number; reveal: RefObject<Group | null> }) {
   const material = useMemo(() => new ShaderMaterial({
      uniforms: { time: { value: 0 }, opacity: { value: 1 } },
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      vertexShader: `varying vec2 vUv;
         void main() { vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float time; uniform float opacity;
         float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
         float noise(vec2 p) { vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
            return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y); }
         void main() {
            float y=vUv.y, x=(vUv.x-.5)*2.;
            float n=noise(vec2(x*6.,y*7.-time*4.));
            float flow=sin(y*11.-time*5.)*.10+sin(y*19.+time*3.)*.045;
            float width=(1.-y)*.80;
            float tongues=sin(x*16.+time*3.+n*3.)*.12*y;
            float d=width-abs(x+flow*y)+tongues+(n-.5)*.28;
            float alpha=smoothstep(-.03,.13,d)*smoothstep(0.,.08,y)*(1.-smoothstep(.85,1.,y));
            vec3 edge=vec3(1.6,.20,.012), core=vec3(2.5,1.65,.20);
            vec3 color=mix(edge,core,smoothstep(.02,.48,d)*(1.-y*.55));
            gl_FragColor=vec4(color,alpha*opacity);
         }`,
   }), []);
   material.userData.labPreview = true;
   useEffect(() => () => material.dispose(), [material]);
   useFrame(({ clock }) => {
      material.uniforms.time.value = clock.elapsedTime;
      material.uniforms.opacity.value = strength === 0 ? 0 : Math.min(1, strength) * (reveal.current?.userData.opacity ?? 1);
   });
   return <group position={[0.47, 0.71, -1.36]} scale={[0.63, 0.80, 0.63]}>
      {[0, Math.PI / 3, -Math.PI / 3].map(angle => <mesh key={angle} rotation={[0, angle, 0]} material={material} renderOrder={3}>
         <planeGeometry args={[1, 1]} />
      </mesh>)}
   </group>;
}
