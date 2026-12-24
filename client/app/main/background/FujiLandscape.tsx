import { useMemo } from "react";
import { BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, Object3D, Vector3 } from "three";

import { randomStream } from "./randomStream";
import { treePose } from "./treePose";

// Batch the static triangles into one draw per landscape feature.
class Surface {
   positions: number[] = [];
   colors: number[] = [];
   transform = new Object3D();
   point = new Vector3();

   add(shape: BufferGeometry, color: Color) {
      const { position } = shape.attributes;
      this.transform.updateMatrix();
      for (let i = 0; i < (shape.index?.count ?? position.count); i++) {
         const p = this.point.fromBufferAttribute(position, shape.index?.getX(i) ?? i).applyMatrix4(this.transform.matrix);
         this.positions.push(p.x, p.y, p.z);
         this.colors.push(color.r, color.g, color.b);
      }
   }

   finish() {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
      geometry.computeVertexNormals();
      return geometry;
   }
}

function volcano() {
   const surface = new Surface();
   const random = randomStream(33);
   const count = 88;
   const ridges = Array.from({ length: count }, () => random());
   const rock = new Color("#876098");
   const snow = new Color("#fff1ed");
   const rings = [0, .08, .24, .47, .68, .83, .94, 1].map((t, row) =>
      ridges.map((ridge, i) => {
         const a = i / count * Math.PI * 2;
         const r = .59 + 12 * t ** 1.55 * (.86 + .2 * ridge);
         const y = 6.1 * (1 - t) + (row === 2 ? (ridge - .5) * 1.25 : random() * .13);
         return [r * Math.cos(a), y, r * Math.sin(a) * .74];
      }));
   for (let j = 1; j < rings.length; j++) {
      for (let i = 0; i < count; i++) {
         const next = (i + 1) % count;
         const a = rings[j - 1], b = rings[j];
         surface.positions.push(...a[i], ...a[next], ...b[i], ...b[i], ...a[next], ...b[next]);
         const color = (j <= 2 ? snow : rock).clone().multiplyScalar(.74 + ridges[i] * .5);
         for (let k = 0; k < 6; k++) surface.colors.push(color.r, color.g, color.b);
      }
   }
   const crater = new CylinderGeometry(.6, .62, .18, count);
   surface.transform.position.y = 6.04;
   surface.add(crater, snow);
   crater.dispose();
   return surface.finish();
}

function shore() {
   const random = randomStream(17);
   const surface = new Surface();
   const cone = new ConeGeometry(1, 1, 6);
   const { transform } = surface;
   for (let i = 0; i < 1150; i++) {
      const x = random() * 32 - 16;
      const z = -4 + random() * 2.2;
      const height = .48 + random() * .77 + .18 * Math.sin(x * 1.65) + Math.pow(Math.abs(x) / 14, 4);
      transform.position.set(x, height / 2, z);
      transform.scale.set(.33, height, .34);
      surface.add(cone, new Color(z < -3 ? "#573c73" : "#282348"));
   }
   cone.dispose();
   return surface.finish();
}

function cherry() {
   const surface = new Surface();
   const random = randomStream(78);
   const twig = new CylinderGeometry(.59, 1, 1, 7);
   const flower = new IcosahedronGeometry(1);
   const up = new Vector3(0, 1, 0);
   const bark = new Color("#381932");
   const { transform } = surface;
   function branch(start: Vector3, direction: Vector3, length: number, radius: number, depth: number) {
      direction.normalize();
      const tip = start.clone().addScaledVector(direction, length);
      transform.position.lerpVectors(start, tip, .5);
      transform.quaternion.setFromUnitVectors(up, direction);
      transform.scale.set(radius, length + radius * .55, radius);
      surface.add(twig, bark);
      if (depth) {
         for (const sign of [-1, 1]) {
            const v = direction.clone().multiplyScalar(.65);
            v.x += .36;
            v.y += sign * (.18 + random() * .48) + .04;
            v.z += random() - .5;
            branch(tip, v, length * (.62 + random() * .18), radius * .63, depth - 1);
         }
      } else {
         for (let i = 0; i < 14; i++) {
            const size = .035 + random() * .112;
            transform.position.copy(tip).add(new Vector3(random() - .5, random() - .5, random() - .5).multiplyScalar(.45));
            transform.scale.set(size * 1.3, size, size);
            transform.rotation.set(random() * 3, random(), random() * 3);
            surface.add(flower, new Color().setHSL(.927 + random() * .055, .83, .42 + random() * .4));
         }
      }
   }
   branch(new Vector3(), new Vector3(.65, 1, 0), 1.65, .31, 6);
   branch(new Vector3(.72, 1.16, 0), new Vector3(.94, .25, -.1), .94, .14, 5);
   branch(new Vector3(.65, 1.08, 0), new Vector3(.6, .85, .12), 1.2, .19, 5);
   branch(new Vector3(.8, 1.28, 0), new Vector3(-.45, 1, .15), 1.1, .18, 5);
   branch(new Vector3(.8, 1.28, 0), new Vector3(.1, 1, -.2), .86, .12, 4);
   twig.dispose();
   flower.dispose();
   return surface.finish();
}

export function FujiLandscape({ aspect = 1.6, showcase = false, studio = false, lean = 7 }) {
   const [mountain, forest, tree] = useMemo(() => [volcano(), shore(), cherry()], []);
   const { scale: treeSize, angle, origin } = treePose(aspect, showcase, lean);
   const peak = 3.2 * aspect;
   // Bring the sun clear of the foothills as the portrait camera tilts up.
   const narrow = Math.max(0, Math.min(1, (1 - aspect) * 2));
   const sunDepth = 24 - 9 * narrow;
   const sunX = -(.192 + .072 * narrow) * aspect * sunDepth;
   const sunRadius = sunDepth * (.0933 - .032 * narrow);
   const { x: baseX, y: baseY } = origin;
   const distant = <>
      <mesh geometry={mountain} position={[peak, 0, -11]}>
         <meshStandardMaterial vertexColors flatShading />
      </mesh>
      <mesh geometry={forest}>
         <meshStandardMaterial vertexColors flatShading />
      </mesh>
      <mesh position={[sunX, .88 + 1.47 * narrow, 10 - sunDepth]} scale={sunRadius}>
         <sphereGeometry args={[1, 48, 24]} />
         <meshBasicMaterial color="#fff1b4" toneMapped={false} />
      </mesh>
   </>;
   return <>
      {distant}
      {!studio && <group scale={[1, -1, 1]}>{distant}</group>}
      <mesh position={[baseX, .06, 4]} scale={[1.3, .32, 1.1]}>
         <icosahedronGeometry args={[1, 1]} />
         <meshStandardMaterial color="#332037" flatShading />
      </mesh>
      <mesh position={[baseX, baseY / 2, 4]}>
         <cylinderGeometry args={[.31 * treeSize, .47 * treeSize, baseY + .2, 9]} />
         <meshStandardMaterial color="#381932" flatShading />
      </mesh>
      <mesh geometry={tree} position={origin} rotation-z={angle} scale={treeSize}>
         <meshStandardMaterial vertexColors flatShading />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -.015, 3.5]}>
         <planeGeometry args={[32, 13]} />
         <meshBasicMaterial color="#37265d" transparent opacity={studio ? 1 : .52} depthWrite={studio} />
      </mesh>
   </>;
}
