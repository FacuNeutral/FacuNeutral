import { useLayoutEffect, useRef } from "react";
import { Color, DataTexture, LatheGeometry, Object3D, RepeatWrapping, Vector2, type InstancedMesh } from "three";

const profile = [[0, -.116], [.046, -.113], [.084, -.096], [.104, -.057], [.107, -.012],
   [.096, .041], [.09, .084], [.098, .103], [.1, .116], [.09, .126], [.078, .12], [.071, .099], [.066, .075], [0, .072]];
const fabric = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 48);
const vertices = fabric.getAttribute("position");
for (let i = 0; i < vertices.count; i++) {
   const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
   const angle = Math.atan2(z, x);
   const fold = 1 + .047 * Math.sin(angle * 7 + y * 29) + .026 * Math.sin(angle * 13 - y * 45);
   vertices.setXYZ(i, x * fold * .81, y + Math.hypot(x, z) * .11 * Math.sin(angle * 3), z * fold * 1.23);
}
fabric.computeVertexNormals();

const weave = new Uint8Array(32 * 32 * 4);
for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
   const warp = ((x >> 2) + (y >> 2)) % 2 === 0;
   const thread = Math.sin(((warp ? x : y) % 4) * Math.PI / 4);
   const shade = Math.round(130 + thread * 105 + 12 * Math.sin(x * 13 + y * 7));
   weave.set([shade, shade, shade, 255], (y * 32 + x) * 4);
}
const burlap = new DataTexture(weave, 32, 32);
burlap.wrapS = burlap.wrapT = RepeatWrapping;
burlap.repeat.set(14, 7);
burlap.needsUpdate = true;

export default function CornSack() {
   const corn = useRef<InstancedMesh>(null);
   const count = 78;
   useLayoutEffect(() => {
      const grain = new Object3D(), color = new Color();
      for (let i = 0; i < count; i++) {
         const radius = Math.sqrt((i + .5) / count), angle = i * 2.39996;
         grain.position.set(Math.cos(angle) * radius * .063, .091 + .046 * (1 - radius * radius), Math.sin(angle) * radius * .096);
         grain.rotation.set(i * 1.7, angle, i * .63);
         grain.scale.set(.012, .014 + .002 * Math.sin(i), .010);
         grain.updateMatrix();
         corn.current!.setMatrixAt(i, grain.matrix);
         corn.current!.setColorAt(i, color.setHSL(.101 + .028 * (1 + Math.sin(i * 3.7)) / 2, .94, .49 + .08 * Math.sin(i * 6.7)));
      }
      corn.current!.instanceMatrix.needsUpdate = true;
      corn.current!.computeBoundingSphere();
   }, []);
   return <>
      <mesh geometry={fabric} castShadow receiveShadow>
         <meshStandardMaterial color="#bc9567" map={burlap} bumpMap={burlap} bumpScale={.003} roughness={1} alphaHash />
      </mesh>
      <instancedMesh ref={corn} args={[undefined, undefined, count]} castShadow receiveShadow>
         <sphereGeometry args={[1, 8, 6]} />
         <meshStandardMaterial roughness={.54} alphaHash />
      </instancedMesh>
   </>;
}
