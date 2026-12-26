import { Quaternion, Vector2, Vector3 } from "three";

const steps = 12;
const turn = Math.PI * 2;
const brass = "#c37a31";
const bronze = "#582c2c";
const lead = "#492439";
const colors = ["#ffb21e", "#ef3468", "#40c8aa", "#ff712d"];
const stem = [
   [0, 0], [.48, 0], [.5, .06], [.47, .1], [.42, .11], [.4, .16], [.32, .2],
   [.25, .27], [.19, .43], [.115, .68], [.16, .74], [.16, .82], [.1, .87],
   [.1, 1.1], [.16, 1.14], [.18, 1.26], [0, 1.26],
].map(([r, y]) => new Vector2(r, y));

function Ring({ radius, y, size = .022 }: { radius: number; y: number; size?: number }) {
   return <mesh position-y={y} rotation-x={Math.PI / 2}>
      <torusGeometry args={[radius, size, 6, 24]} />
      <meshStandardMaterial color={brass} metalness={.38} roughness={.32} />
   </mesh>;
}

function panel(index: number) {
   const point = (offset: number, radius: number, y: number) => {
      const angle = (index + offset) * turn / steps;
      return new Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
   };
   const top = point(0, .22, 2.16);
   const left = point(-.5, .65, 1.99);
   const right = point(.5, .65, 1.99);
   const tip = point(0, .9, 1.72);
   const a = point(-.5, .99, 1.48);
   const b = point(.5, .99, 1.48);
   const bottom = point(0, 1.02, 1.36);
   const next = point(1, .22, 2.16);
   const nextTip = point(1, .9, 1.72);
   const pane = (color: string, ...vertices: Vector3[]) => {
      const data = new Float32Array(vertices.flatMap(v => v.toArray()));
      return <mesh>
         <bufferGeometry><bufferAttribute attach="attributes-position" args={[data, 3]} /></bufferGeometry>
         <meshBasicMaterial color={color} side={2} />
      </mesh>;
   };
   return <group key={index}>
      {pane(colors[index % 4], top, left, tip, tip, right, top)}
      {pane("#ffcc55", top, right, next)}
      {pane(index % 2 ? "#ff9336" : "#ffda67", tip, a, bottom, bottom, b, tip)}
      {pane("#fff0ab", tip, b, right, right, b, nextTip)}
      {[[top,left],[top,right],[left,tip],[tip,right],[tip,a],[tip,b],[a,bottom],[bottom,b],[right,b]].map(([start,end], i) => {
         const delta = end.clone().sub(start);
         return <mesh key={i} position={start.clone().lerp(end, .5)}
            quaternion={new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), delta.clone().normalize())}>
            <cylinderGeometry args={[.016, .016, delta.length() + .015, 5]} />
            <meshStandardMaterial color={lead} />
         </mesh>;
      })}
      <mesh position={tip}><icosahedronGeometry args={[.044]} /><meshStandardMaterial color={brass} /></mesh>
   </group>;
}

const glass = Array.from({ length: steps }, (_, index) => panel(index));

function Lamp() {
   return <>
      <mesh castShadow>
         <latheGeometry args={[stem, 24]} />
         <meshStandardMaterial color={bronze} flatShading />
      </mesh>
      <Ring radius={.47} y={.09} /><Ring radius={.38} y={.17} />
      <Ring radius={.153} y={.75} /><Ring radius={.147} y={.82} />
      <Ring radius={.12} y={1.12} />
      {glass}
      <mesh position-y={2.19}><cylinderGeometry args={[.11, .29, .13, 24]} /><meshStandardMaterial color={bronze} /></mesh>
      <Ring radius={.27} y={2.14} /><Ring radius={.11} y={2.25} />
      <mesh position-y={2.36}><icosahedronGeometry args={[.11, 1]} /><meshStandardMaterial color={brass} flatShading /></mesh>
      <pointLight color="#ff9734" intensity={4} position={[0, 1.42, 0]} distance={3.8} />
   </>;
}

function Plant() {
   return <group position={[-1.25, 0, -.77]}>
      <mesh position-y={.25} castShadow><cylinderGeometry args={[.38,.27,.5,10]} /><meshStandardMaterial color="#bf5448" flatShading /></mesh>
      <mesh position-y={.46}><cylinderGeometry args={[.41,.41,.11,10]} /><meshStandardMaterial color="#ff9262" /></mesh>
      <mesh position-y={.52}><cylinderGeometry args={[.35,.35,.02,10]} /><meshStandardMaterial color={bronze} /></mesh>
      {Array.from({ length: 15 }, (_, i) => <group key={i} position-y={.5} rotation-y={i * 2.4}>
         <group rotation-x={.18 + i * .059}>
            <mesh position-y={.34} scale={[.155,.44 - i * .008,.084]} castShadow>
               <icosahedronGeometry args={[1]} /><meshStandardMaterial color={["#669647","#1e846b","#95b941"][i%3]} flatShading />
            </mesh>
         </group>
      </group>)}
   </group>;
}

export default function Workshop() {
   return <>
      {Array.from({length: 18}, (_, i) => <mesh key={i} position={[0,-.095,(i-8.5)*.56]} receiveShadow>
         <boxGeometry args={[10,.19,.552]} />
         <meshStandardMaterial color={["#843d39","#77353a","#96493d","#884039","#713537"][i%5]} />
      </mesh>)}
      <Lamp />
      <Plant />
      {["#224459","#9a3246","#216965"].map((color,i) => <group key={color} position={[1.38,.1+i*.2,-.65]} rotation-y={.18+i*.23}>
         <mesh castShadow receiveShadow><boxGeometry args={[.85,.16,1.18]} /><meshStandardMaterial color="#ffdea2" /></mesh>
         {[-.09,.09].map(y => <mesh key={y} position-y={y} receiveShadow><boxGeometry args={[.94,.03,1.24]} /><meshStandardMaterial color={color} /></mesh>)}
         <mesh position-x={-.42}><boxGeometry args={[.1,.19,1.24]} /><meshStandardMaterial color={color} /></mesh>
         {[-.49,.49].map(z => <mesh key={z} position={[-.42,0,z]}><boxGeometry args={[.11,.195,.04]} /><meshStandardMaterial color={brass} /></mesh>)}
      </group>)}
      <group position={[-.94,0,.83]}>
         <mesh castShadow position-y={.23}><cylinderGeometry args={[.19,.19,.4,16]} /><meshStandardMaterial color="#148284" /></mesh>
         {[.035,.45].map(y => <mesh key={y} position-y={y}><cylinderGeometry args={[.24,.24,.07,16]} /><meshStandardMaterial color="#d3924c" /></mesh>)}
         <mesh position-y={.49}><cylinderGeometry args={[.073,.073,.02]} /><meshStandardMaterial color={bronze} /></mesh>
      </group>
      <group position={[.53,.08,1.12]} rotation-z={Math.PI/2} rotation-x={.39}>
         <mesh castShadow><cylinderGeometry args={[.083,.083,.55,8]} /><meshStandardMaterial color="#e54f34" /></mesh>
         <mesh position-y={.58} castShadow><cylinderGeometry args={[.016,.036,.62,8]} /><meshStandardMaterial color="#bfced7" /></mesh>
         <Ring radius={.078} y={.24} />
      </group>
   </>;
}
