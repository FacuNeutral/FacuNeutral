import { useEffect, useMemo } from "react";
import { DataTexture, ExtrudeGeometry, RepeatWrapping, RGBAFormat, Shape, ShapeGeometry } from "three";

/** Flush rear emblem, with the bite and separate leaf facing the back of the phone. */
function AppleLogo() {
   const geometry = useMemo(() => {
      const body = new Shape();
      body.moveTo(0, .25);
      body.bezierCurveTo(-.13, .25, -.2, .34, -.34, .29);
      body.bezierCurveTo(-.61, .2, -.56, -.15, -.4, -.39);
      body.bezierCurveTo(-.24, -.64, -.2, -.49, -.03, -.49);
      body.bezierCurveTo(.13, -.49, .2, -.63, .35, -.42);
      body.bezierCurveTo(.41, -.34, .45, -.26, .47, -.2);
      body.bezierCurveTo(.23, -.14, .2, .12, .43, .23);
      body.bezierCurveTo(.3, .39, .13, .31, 0, .25);
      body.closePath();
      const leaf = new Shape();
      leaf.moveTo(.02, .34);
      leaf.bezierCurveTo(0, .49, .13, .64, .29, .65);
      leaf.bezierCurveTo(.3, .49, .18, .35, .02, .34);
      leaf.closePath();
      return new ShapeGeometry([body, leaf], 32);
   }, []);
   useEffect(() => () => geometry.dispose(), [geometry]);
   return <mesh geometry={geometry} position={[0, -.3, -.211]} rotation-y={Math.PI}>
      <meshStandardMaterial color="#191a1b" metalness={1} roughness={.17} />
   </mesh>;
}

/** Rounded, beveled chassis; dimensions are in world units, front faces +Z. */
function Plate({ width, height, depth, radius, z = 0, color, metalness = .8, roughness = .23, brushed = false }: {
   width: number; height: number; depth: number; radius: number; z?: number; color: string; metalness?: number; roughness?: number; brushed?: boolean;
}) {
   const texture = useMemo(() => {
      if (!brushed) return null;
      const data = new Uint8Array(64 * 256 * 4);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
         const i = (y * 64 + x) * 4;
         const grain = 155 + Math.round(45 * Math.sin(y * 73.17) + 8 * Math.sin(x * 31.71 + y));
         data[i] = data[i + 1] = data[i + 2] = grain; data[i + 3] = 255;
      }
      const map = new DataTexture(data, 64, 256, RGBAFormat);
      map.wrapS = map.wrapT = RepeatWrapping; map.repeat.set(2, 5); map.needsUpdate = true;
      return map;
   }, [brushed]);
   useEffect(() => () => texture?.dispose(), [texture]);
   const geometry = useMemo(() => {
      const x = -width / 2, y = -height / 2, r = radius;
      const shape = new Shape();
      shape.moveTo(x + r, y); shape.lineTo(x + width - r, y);
      shape.quadraticCurveTo(x + width, y, x + width, y + r);
      shape.lineTo(x + width, y + height - r); shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
      shape.lineTo(x + r, y + height); shape.quadraticCurveTo(x, y + height, x, y + height - r);
      shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y);
      const result = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: .018, bevelThickness: .018, bevelSegments: 3, steps: 1, curveSegments: 12 });
      result.translate(0, 0, -depth / 2);
      return result;
   }, [width, height, depth, radius]);
   useEffect(() => () => geometry.dispose(), [geometry]);
   return <mesh geometry={geometry} position-z={z} castShadow receiveShadow>
      <meshPhysicalMaterial color={color} metalness={metalness} roughness={roughness} roughnessMap={texture} clearcoat={1} clearcoatRoughness={.16} />
   </mesh>;
}

/** Independent production-preview prop, shared with the Model Test Lab. */
export default function PhoneModel({ width = 3.9, height = 8.2 }: { width?: number; height?: number }) {
   const cameraX = -width / 2 + .8, cameraY = height / 2 - 1;
   return <group>
      <Plate width={width} height={height} depth={.32} radius={.43} color="#24262a" />
      <Plate width={width - .07} height={height - .07} depth={.025} radius={.4} z={-.178} color={width > 5 ? "#303238" : "#303132"} metalness={width > 5 ? .45 : .8} roughness={.38} brushed />
      <Plate width={width - .06} height={height - .06} depth={.025} radius={.4} z={.178} color="#080b0c" metalness={.2} />
      <group position={[cameraX, cameraY, -.265]}>
         <Plate width={1.48} height={1.65} depth={.14} radius={.33} color="#202226" />
         {[[-.36, .43], [.36, 0], [-.36, -.43]].map(([x, y], i) => <group key={i} position={[x, y, -.13]} rotation-x={Math.PI / 2}>
            <mesh><cylinderGeometry args={[.285, .285, .1, 40]} /><meshStandardMaterial color="#41444a" metalness={1} roughness={.18} /></mesh>
            <mesh position-y={-.06}><cylinderGeometry args={[.245, .245, .04, 40]} /><meshPhysicalMaterial color="#030809" metalness={.4} roughness={.08} clearcoat={1} /></mesh>
            <mesh position-y={-.085} scale={[1, .12, 1]}><sphereGeometry args={[.135, 24, 16]} /><meshPhysicalMaterial color="#16364b" metalness={.8} roughness={.08} clearcoat={1} /></mesh>
         </group>)}
         <mesh position={[.36, .54, -.1]}><sphereGeometry args={[.13, 24, 16]} /><meshStandardMaterial color="#e8e4cf" roughness={.28} /></mesh>
         <mesh position={[.36, -.53, -.1]}><sphereGeometry args={[.12, 24, 16]} /><meshStandardMaterial color="#111815" roughness={.35} /></mesh>
      </group>
      {[-1, 1].map(side => <group key={side} position={[side * (width / 2 + .025), height * .2, 0]}>
         <mesh position-y={side === 1 ? 0 : .35}><boxGeometry args={[.045, side === 1 ? .7 : .42, .08]} /><meshStandardMaterial color="#3b3e44" metalness={.9} roughness={.25} /></mesh>
         {side === -1 && <mesh position-y={-.25}><boxGeometry args={[.045, .42, .08]} /><meshStandardMaterial color="#3b3e44" metalness={.9} roughness={.25} /></mesh>}
      </group>)}
      <mesh position={[0, -height / 2 - .015, 0]}><boxGeometry args={[.45, .025, .1]} /><meshStandardMaterial color="#101513" /></mesh>
      {[-1, 1].flatMap(side => Array.from({ length: 5 }, (_, i) => <mesh key={`${side}-${i}`} position={[side * (.58 + i * .11), -height / 2 - .02, 0]}>
         <cylinderGeometry args={[.022, .022, .025, 8]} /><meshStandardMaterial color="#151a18" />
      </mesh>))}
      {width > 5
         ? <mesh position={[0, -.3, -.205]} scale={[.6, 1, .12]} rotation-z={-.5}><sphereGeometry args={[.28, 24, 16]} /><meshStandardMaterial color="#565a62" metalness={1} roughness={.17} /></mesh>
         : <AppleLogo />}
      {[-1, 1].flatMap(side => [-.31, .31].map(y => <mesh key={`${side}-${y}`} position={[side * (width / 2 + .02), height * y, 0]}><boxGeometry args={[.025, .045, .33]} /><meshStandardMaterial color="#171c19" /></mesh>))}
   </group>;
}
