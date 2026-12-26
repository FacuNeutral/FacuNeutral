import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BufferGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Mesh, type MeshBasicMaterial, Raycaster, type SphereGeometry, Vector3 } from "three";

import { Surface } from "./Surface";
import { FujiLakeside } from "./FujiLakeside";
import { randomStream } from "./randomStream";
import { treePose } from "./treePose";
import { fujiSurface } from "./fujiSurface";

// Cast onto the actual triangles so the small trees stay grounded on uneven ridges.
function trailDetails(mountain: BufferGeometry) {
   const terrain = new Mesh(mountain);
   const ray = new Raycaster();
   const surface = new Surface();
   const pose = surface.transform;
   const twig = new CylinderGeometry(.38, 1, 1, 5);
   const bark = new Color("#321e30");
   function anchor(slope: number, angle: number) {
      const direction = new Vector3(Math.sin(angle), 0, .74 * Math.cos(angle)).normalize();
      ray.set(direction.clone().multiplyScalar(14).setY(6.1 * (1 - slope)), direction.negate());
      return ray.intersectObject(terrain, false)[0]?.point;
   }
   for (const [slope, angle, height] of [[.45,-.44,.42],[.5,.36,.32],[.39,.62,.28],[.53,-.31,.24]]) {
      const root = anchor(slope, angle);
      if (!root) continue;
      function branch(start: Vector3, length: number, tilt: number, radius: number) {
         pose.rotation.set(.1, 0, tilt);
         const delta = new Vector3(0, length, 0).applyEuler(pose.rotation);
         pose.position.copy(start).addScaledVector(delta,.5);
         pose.scale.set(radius, length, radius);
         surface.add(twig, bark);
         return start.clone().add(delta);
      }
      branch(root, height, .08, .028);
      for (let i = 0; i < 5; i++) {
         const sign = i % 2 ? 1 : -1;
         const base = root.clone().addScaledVector(new Vector3(-.08,1,.1),height*(.32+i*.12));
         const tip = branch(base, height*(.38-i*.05), sign*.96, .016);
         branch(tip, height*.17, sign*.27, .009);
      }
   }
   if (!Array.isArray(terrain.material)) terrain.material.dispose();
   twig.dispose();
   return surface.finish();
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

function Sunset({ x, y, depth, radius, aspect, studio, elapsed }: {
   x: number; y: number; depth: number; radius: number; aspect: number; studio: boolean; elapsed?: { current: number };
}) {
   const sunlight = "#fff1b4";
   // Shade only the water surface, so the banks interrupt the path of light.
   const water = useMemo(() => {
      const light = { value: new Vector3() };
      const shade: MeshBasicMaterial["onBeforeCompile"] = shader => {
         shader.uniforms.lakeLight = light;
         shader.vertexShader = "varying vec3 lakePoint;\n" + shader.vertexShader.replace(
            "#include <begin_vertex>", "#include <begin_vertex>\nlakePoint = (modelMatrix * vec4(position, 1.)).xyz;",
         );
         shader.fragmentShader = "varying vec3 lakePoint; uniform vec3 lakeLight;\n" + shader.fragmentShader.replace(
            "#include <opaque_fragment>", `
            vec3 ray = lakePoint - cameraPosition;
            float offset = ray.x / -ray.z - lakeLight.x;
            float spread = exp(-offset * offset * 4.);
            float wave = sin(58. * lakePoint.z + 3. * lakePoint.x + lakeLight.y * 1.6);
            float crest = smoothstep(.42, .99, wave) * (.6 + .4 * sin(11. * lakePoint.x + lakeLight.y));
            outgoingLight += vec3(1., .88, .46) * lakeLight.z * spread * (.26 + 3.2 * crest);
            #include <opaque_fragment>`,
         );
      };
      return { shade, update(direction: number, time: number, strength: number) {
         light.value.set(direction, time, strength);
      } };
   }, []);
   const sun = useRef<Mesh<SphereGeometry, MeshBasicMaterial>>(null);
   const reflection = useRef<Mesh<SphereGeometry, MeshBasicMaterial>>(null);
   useFrame(({ camera }) => {
      if (studio) return;
      const disc = sun.current!;
      const mirror = reflection.current!;
      const progress = Math.max(0, Math.min(1, (10 - camera.position.z) / 5.4));
      const t = progress * progress * (3 - 2 * progress);
      const narrow = (24 - depth) / 9;
      // Keep both the sun and its reflection beyond the far side of Fuji.
      const distance = 32;
      const horizontal = x / depth * (1 - t) - Math.min(.51, (.257 - .093 * narrow) * aspect) * t;
      const vertical = (y - 2 - 1.48 * narrow) / depth * (1 - t) + (.222 + .061 * narrow - .46 * Math.abs(horizontal)) * t;
      const size = distance * (radius / depth * (1 - t) + (.094 - .034 * narrow) * t);
      disc.position.set(horizontal, vertical, -1).multiplyScalar(distance)
         .applyQuaternion(camera.quaternion).add(camera.position);
      disc.scale.setScalar(size);
      const direction = (disc.position.x - camera.position.x) / (camera.position.z - disc.position.z);
      water.update(direction, elapsed?.current ?? 0, Math.max(0, (t - .4) / .6));
      mirror.visible = t > .4;
      mirror.position.copy(disc.position);
      mirror.position.y = -.03 - disc.position.y;
      mirror.scale.set(size, size * .83, size);
      mirror.material.opacity = .68 * Math.max(0, (t - .4) / .6);
   });
   return <>
      <mesh rotation-x={-Math.PI / 2} position={[0, -.015, 3.5]}>
         <planeGeometry args={[32, 13]} />
         <meshBasicMaterial onBeforeCompile={water.shade} color="#37265d" transparent opacity={studio ? 1 : .52} depthWrite={studio} />
      </mesh>
      <mesh ref={sun} position={[x, y, 10 - depth]} scale={radius}>
         <sphereGeometry args={[1, 48, 24]} />
         <meshBasicMaterial color={sunlight} toneMapped={false} />
      </mesh>
      {!studio && <mesh ref={reflection} renderOrder={-4}>
         <sphereGeometry args={[1, 32, 16]} />
         <meshBasicMaterial color={sunlight} transparent depthWrite={false} toneMapped={false} />
      </mesh>}
   </>;
}

export function FujiLandscape({ elapsed, aspect = 1.6, showcase = false, studio = false, detailed = false, lean = 7 }: {
   elapsed?: { current: number };
   aspect?: number;
   showcase?: boolean;
   studio?: boolean;
   detailed?: boolean;
   lean?: number;
}) {
   const { shade, setDetail } = useMemo(() => {
      const detail = { value: Number(detailed) };
      return { shade: fujiSurface(detail), setDetail(value: number) { detail.value = value; } };
   }, [detailed]);
   useFrame(({ camera }) => {
      if (studio) return;
      const t = Math.max(0, Math.min(1, (6 - camera.position.z) / 10));
      setDetail(t * t * (3 - 2 * t));
   });
   const [mountain, forest, tree] = useMemo(() => [volcano(), shore(), cherry()], []);
   const details = useMemo(() => trailDetails(mountain), [mountain]);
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
         <meshStandardMaterial vertexColors flatShading onBeforeCompile={shade} />
      </mesh>
      <mesh geometry={forest}>
         <meshStandardMaterial vertexColors flatShading />
      </mesh>
   </>;
   return <>
      {distant}
      {!studio && <group position-x={peak}><FujiLakeside aspect={aspect} /></group>}
      {(!studio || detailed) && <mesh geometry={details} position={[peak, 0, -11]}>
         <meshStandardMaterial vertexColors flatShading />
      </mesh>}
      <Sunset elapsed={elapsed} aspect={aspect} x={sunX} y={.88 + 1.47 * narrow} depth={sunDepth} radius={sunRadius} studio={studio} />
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

   </>;
}
