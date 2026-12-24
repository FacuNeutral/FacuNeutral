import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import { CatmullRomCurve3, Color, InstancedMesh, Object3D, Path, Shape, Vector3, type Group, type Mesh } from "three";

const locationPin = new Shape();
locationPin.moveTo(0, -.61);
locationPin.bezierCurveTo(-.1, -.46, -.38, -.24, -.38, 0);
locationPin.absarc(0, 0, .38, Math.PI, 0, true);
locationPin.bezierCurveTo(.38, -.24, .1, -.46, 0, -.61);
const opening = new Path();
opening.absarc(0, 0, .2, 0, 2 * Math.PI, false);
locationPin.holes.push(opening);
const bevel = { depth: .08, bevelSegments: 5, bevelSize: .035, bevelThickness: .04 };

const route = new CatmullRomCurve3([
   [-1.25, 1.25], [-.1, 1.25], [0, 1.15], [0, .1], [.1, 0], [1.15, 0], [1.25, -.1], [1.25, -1.25],
].map(([x,z]) => new Vector3(x, .07, z)), false, "catmullrom", .14);

// Draw the entire street grid, including lit windows, in a single batch.
function streetGrid() {
   const blocks: [number, number, number, number, number, number, string][] = [];
   for (let row = -4; row < 4; row++) for (let col = -4; col < 4; col++) {
      const x = (col + .5) * 1.25, z = (row + .5) * 1.25;
      const seed = (row + 4) * 17 + (col + 4) * 13;
      blocks.push([x, 0, z, .99, .09, .99, "#9892c9"]);
      if (seed % 6 === 0 || (row === 1 && col === -1)) {
         blocks.push([x, .05, z, .89, .03, .89, "#43ac9c"],
            [x, .07, z, .09, .02, .9, "#f1ecc8"],
            [x, .07, z, .9, .02, .09, "#f1ecc8"]);
         for (const dx of [-.24, .24]) for (const dz of [-.24, .24]) {
            blocks.push([x + dx, .16, z + dz, .27, .2, .27, dx * dz > 0 ? "#93e3ae" : "#56c4b2"]);
         }
         continue;
      }
      for (let i = -2; i <= 2; i++) {
         blocks.push([x + i * .046 - .37, .008, z + .625, .022, .01, .18, "#a9a8d5"]);
      }
      for (const side of [-1, 1]) {
         const cx = x + side * .212;
         const floors = (seed + side + 2) % (row === 0 || row === 1 ? 3 : 5) + 1;
         const h = floors * .14;
         const shade = ["#6858ad", "#9583cc", "#53457f", "#bf9abb"][(seed + side + 1) % 4];
         blocks.push([cx, h / 2, z, .37, h, .73, shade],
            [cx, h, z, .4, .035, .76, "#d2bbef"],
            [cx, h + .045, z - .16, .19, .08, .21, "#998bd0"]);
         for (let i = 1; i <= floors; i++) {
            const light = (i + seed) % 3 ? "#423970" : "#ffdb90";
            blocks.push([cx, i * .14 - .065, z + .366, .26, .049, .008, light],
               [cx - .186, i * .14 - .065, z, .008, .049, .59, light]);
         }
      }
   }
   return blocks;
}
const grid = streetGrid();

export default function CityPreview() {
   const buildings = useRef<InstancedMesh>(null);
   const pin = useRef<Group>(null);
   const marker = useRef<Mesh>(null);
   useLayoutEffect(() => {
      const object = new Object3D(), color = new Color();
      grid.forEach(([x,y,z,w,h,d,shade], i) => {
         object.position.set(x,y,z);
         object.scale.set(w,h,d);
         object.updateMatrix();
         buildings.current.setMatrixAt(i, object.matrix);
         buildings.current.setColorAt(i, color.set(shade));
      });
   }, []);
   useFrame(({clock}) => {
      const t = clock.elapsedTime;
      pin.current.position.y = .6 + .075 * Math.sin(t * 2.6);
      route.getPointAt((t / 5) % 1, marker.current.position);
   });

   return <group rotation-y={.55} position={[0, 0, .48]}>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
         <planeGeometry args={[12,12]} />
         <meshStandardMaterial color="#342f57" />
      </mesh>
      <instancedMesh args={[undefined, undefined, grid.length]} ref={buildings} castShadow receiveShadow>
         <boxGeometry />
         <meshStandardMaterial />
      </instancedMesh>
      <mesh>
         <tubeGeometry args={[route, 96, .043, 8, false]} />
         <meshBasicMaterial color="#48ffd5" toneMapped={false} />
      </mesh>
      <mesh ref={marker}>
         <sphereGeometry args={[.093]} />
         <meshBasicMaterial color="white" />
      </mesh>
      <mesh position={[-1.25, .08, 1.25]} rotation-x={-Math.PI / 2}>
         <ringGeometry args={[.09, .14, 36]} />
         <meshBasicMaterial color="white" />
      </mesh>
      <group position={[1.25, 0, -1.25]}>
         <mesh rotation-x={-Math.PI / 2} position-y={.09}>
            <ringGeometry args={[.16,.2,40]} />
            <meshBasicMaterial color="#ffc6ff" />
         </mesh>
         <group ref={pin}>
            <Billboard>
               <mesh castShadow>
                  <extrudeGeometry args={[locationPin, bevel]} />
                  <meshStandardMaterial color="#ff75f7" emissive="#8527b2" />
               </mesh>
            </Billboard>
         </group>
      </group>
   </group>;
}

