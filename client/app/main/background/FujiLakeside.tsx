import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, type Group, IcosahedronGeometry, MeshStandardMaterial, Vector3 } from "three";
import { Surface } from "./Surface";
import { StoneFountain } from "./StoneFountain";
import { randomStream } from "./randomStream";

function lakeside(aspect: number) {
   const random = randomStream(529);
   const surface = new Surface();
   const pose = surface.transform;
   const rock = new IcosahedronGeometry(1, 0);
   const wood = new CylinderGeometry(.55, 1, 1, 5);
   const crown = new ConeGeometry(1, 1, 9);
   const pineGreen = new Color("#245344");
   const cube = new BoxGeometry();
   const up = new Vector3(0, 1, 0);
   const bark = new Color("#472b42");
   const frost = new Color("#d2bed1");

   function mound(p: Vector3, w: number, h: number, d: number, color: Color) {
      pose.position.copy(p);
      pose.scale.set(w, h, d);
      pose.rotation.set(0, random() * .45, 0);
      surface.add(rock, color);
   }
   function limb(a: Vector3, b: Vector3, width: number) {
      pose.position.lerpVectors(a, b, .5);
      pose.scale.set(width, a.distanceTo(b), width);
      pose.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      surface.add(wood, bark);
   }
   function tree(x: number, z: number, h: number, kind: "pine" | "bare" | "maple") {
      const root = new Vector3(x, .05, z);
      const lean = (random() - .5) * .21;
      const axis = new Vector3(lean, 1, 0).multiplyScalar(h);
      const pine = kind === "pine";
      limb(root, root.clone().addScaledVector(axis, pine ? .76 : kind === "bare" ? 1 : .88), h * .023);
      if (pine) {
         // Overlapping whorls hide the leader and taper to a single point.
         for (let tier = 0; tier < 5; tier++) {
            const radius = h * (.225 - tier * .037);
            pose.position.copy(root).addScaledVector(axis, .39 + tier * .13);
            pose.scale.set(radius, h * .27, radius);
            pose.rotation.set(0, tier * .73, -Math.atan(lean));
            surface.add(crown, pineGreen);
         }
         // Fit a light snow cap to the last tier without changing the tree seed.
         const cap = .074 + .018 * Math.sin(x * 7 + z);
         pose.position.copy(root).addScaledVector(axis, 1.05 - cap / 2);
         pose.scale.set(.34 * cap, cap, .34 * cap).multiplyScalar(h);
         surface.add(crown, frost);
         if (z > 0) {
            pose.position.addScaledVector(axis, -.022);
            pose.scale.set(.029, .012, .027).multiplyScalar(h);
            surface.add(rock, frost);
         }
      }
      const bare = kind === "bare";
      const branches = z < 0 ? 7 : 14;
      for (let i = 0; i < branches; i++) {
         const t = i / branches;
         const angle = i * 2.4 + random() * .55;
         const start = root.clone().addScaledVector(axis, .23 + .71 * t);
         const reach = h * (pine ? .21 - .19 * t : .26 - .18 * t) * (.55 + .6 * random());
         const tip = start.clone().add(new Vector3(Math.cos(angle), bare ? .98 : .29, Math.sin(angle)).multiplyScalar(reach));
         limb(start, tip, h * (bare ? .007 : .012));
         if (bare) {
            for (const sign of [-1, 1]) {
               limb(tip, tip.clone().add(new Vector3(sign * .5, 1, .3).multiplyScalar(reach * .55)), h * .004);
            }
            continue;
         }
         const width = h * (pine ? .15 - .128 * t : (.16 - .09 * t) * 1.24);
         const needles = new Color(kind === "maple" ? "#ff3722" : i % 3 ? "#215045" : "#587440");
         needles.multiplyScalar(.45 + random() * .9);
         mound(tip, width, width * (kind === "maple" ? .89 : .42), width * .8, needles);
         if (i % 4 === 1) mound(tip.addScaledVector(up, width * .29), width * .72, width * .12, width * .58, frost);
      }
   }

   const scale = Math.min(1.46, aspect * .76);
   const center = .80 * aspect;
   const eave = center + .78 * scale;
   // Stagger the banks in depth to leave a channel through the reflected summit.
   for (const side of [-1, 1]) {
      for (let i = 0; i < 44; i++) {
         const z = i < 28 ? -1.7 + random() : 1.25 + random() * 1.1;
         const offset = i < 28 ? .36 + random() * 2.3 : .87 + random() * .58;
         const x = side > 0 && i >= 28 ? eave + .72 + (offset - .87) * aspect : side * offset * aspect;
         mound(new Vector3(x, 0, z), .45, .13, .41, bark);
         if (i < 28 || i % 3 === 0) {
            tree(x, z, .6 + random() * (i < 28 ? .95 : 1.38), i % 5 === 0 ? "bare" : "pine");
         }
      }
   }
   mound(new Vector3(-.8 * aspect, 0, 2), .67, .14, .56, bark);
   // Keep the trunk and lower branches outside the roof, even on narrow screens.
   const pineX = Math.max(eave + .62, 1.68 * aspect);
   mound(new Vector3(pineX, 0, .28), .49, .14, .43, bark);
   tree(-.96 * aspect, 1.65, 2.03, "pine");
   tree(-.92 * aspect, 2.12, 2.29, "pine");
   tree(-.54 * aspect, 2.39, 1.08, "maple");
   tree(pineX, .28, 2.38, "pine");

   const terrace = .36 + .49 * Math.max(0, 1 - aspect);
   const point = (x: number, y: number, z: number) => new Vector3(center + x * scale, terrace + y * scale, .85 + z * scale);
   mound(new Vector3(center, 0, .85), 1.22 * scale, terrace + .31, .95 * scale, bark);
   mound(new Vector3(center, terrace, .85), .94 * scale, .13, .64 * scale, frost);
   function box(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
      pose.rotation.set(0, 0, 0);
      pose.position.copy(point(x, y, z));
      pose.scale.set(w, h, d).multiplyScalar(scale);
      surface.add(cube, new Color(color));
   }
   box(0,.21,0,1.18,.13,.81,"#67333b");
   box(0,.49,0,.91,.45,.57,"#ffc476");
   for (let i = -3; i <= 3; i++) box(i*.16,.49,0,.038,.53,.62,"#451f30");
   for (const y of [.35,.59,.7]) box(0,y,0,1,.043,.63,"#522438");

   // Sweep a tiled hip roof from the ridge to the lifted corners.
   const tile = new Color("#554568");
   for (const side of [-1, 1]) {
      function roof(u: number, v: number) {
         return point(side * u * (.32 + .46*v), 1.16 - .47*v + .14*v**3 + .14*u**6*v, side * .53*v);
      }
      function triangle(a: Vector3, b: Vector3, c: Vector3, color: Color) {
         for (const p of [a,b,c]) {
            surface.positions.push(p.x,p.y,p.z);
            surface.colors.push(color.r,color.g,color.b);
         }
      }
      for (let i = 0; i < 24; i++) {
         const u = i/12 - 1, next = (i+1)/12 - 1;
         const color = tile.clone().multiplyScalar(i % 2 ? 1 : 1.8);
         for (let j = 0; j < 6; j++) {
            const v = j/6, end = (j+1)/6;
            triangle(roof(u,v), roof(u,end), roof(next,v), color);
            triangle(roof(next,v), roof(u,end), roof(next,end), color);
            if (i === 0) {
               const ridge = (t: number) => point(-side * (.32 + .46*t), 1.16 - .47*t + .14*t**3, 0);
               for (const sign of [-1, 1]) {
                  const edge = (t: number) => roof(-1,t).setZ(.85 + sign * .53*t*scale);
                  triangle(ridge(v), edge(v), edge(end), tile);
                  triangle(ridge(v), edge(end), ridge(end), tile);
               }
            }
         }
         limb(roof(u,1), roof(next,1), .044*scale);
         mound(roof(u,1).addScaledVector(up,.036*scale), .063*scale, .022*scale, .045*scale, frost);
      }
   }
   box(0,.81,0,1.05,.24,.73,"#482435");
   box(0,1.17,0,.83,.065,.09,"#492537");
   // Keep the low maple in front of the pines and stagger the taller crowns.
   mound(new Vector3(-.54 * aspect, 0, 2.39), .42, .12, .4, bark);
   for (const [x, z, height] of [[-.59, 1.21, 1.18], [1.49, -.51, 2.88]]) {
      mound(new Vector3(x * aspect, 0, z), .56, .14, .53, bark);
      tree(x * aspect, z, height, "maple");
   }
   crown.dispose();
   cube.dispose();
   wood.dispose();
   rock.dispose();
   return surface.finish();
}

export function FujiLakeside({ aspect = 1.6, studio = false }) {
   const geometry = useMemo(() => lakeside(aspect), [aspect]);
   // Stand in front of the cabin's nearest eave, on the near bank.
   const fountain = useRef<Group>(null);
   const depth = 2.38;
   const fountainZ = 4.6 - depth;
   const scale = Math.min(.34, .245 * aspect);
   const slope = Math.tan(Math.PI / 8) * aspect;
   // Crop the outer lip slightly at the right edge.
   const yaw = -Math.atan(slope) - .27;
   const rim = .94 * Math.hypot(1, slope);
   const fountainX = .12 * aspect + depth * slope - scale * rim;
   const { material, stone, fade } = useMemo(() => {
      const material = new MeshStandardMaterial({
         vertexColors: true, flatShading: true, side: DoubleSide, transparent: !studio, forceSinglePass: true,
      });
      // Preserve the pale stone highlights through the binary grid and corner fade.
      const stone = material.clone();
      stone.color.setScalar(3.2);
      return { material, stone, fade(t: number) {
         stone.opacity = material.opacity = t * t * (3 - 2 * t);
         stone.visible = material.visible = t > 0;
      } };
   }, [studio]);
   useFrame(({ camera }) => {
      if (studio) return;
      const t = Math.max(0, Math.min(1, (8.6 - camera.position.z) / 3.6));
      fade(t);
      // Keep the plinth grounded until the lower edge of the view reaches it.
      const bottom = camera.position.y - (camera.position.z - fountainZ) * Math.tan(Math.PI / 8 - camera.rotation.x);
      fountain.current!.position.y = Math.max(0, bottom);
   });
   return <group>
      <mesh geometry={geometry} material={material} renderOrder={-2} />
      {!studio && <group ref={fountain} position={[fountainX, 0, fountainZ]} rotation-y={yaw} scale={scale}>
         <StoneFountain material={stone} />
      </group>}
      {!studio && <mesh geometry={geometry} material={material} scale-y={-1} renderOrder={-3} />}
   </group>;
}
