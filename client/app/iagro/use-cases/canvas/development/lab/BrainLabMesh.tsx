import { useMemo } from "react";
import { BufferAttribute, SphereGeometry } from "three";

function cortex(side: number, lower: boolean) {
   const mesh = new SphereGeometry(1, lower ? 80 : 160, lower ? 56 : 112);
   const vertices = mesh.getAttribute("position");
   const folds = new Float32Array(vertices.count);
   for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
      // Warp alternating ridges around the frontal, temporal and parietal lobes.
      const u = 6 * x + 1.3 * Math.sin(6 * z + y);
      const v = 8 * y + 1.4 * Math.sin(4 * x - 3 * z);
      const w = 11 * z + 1.5 * Math.sin(6 * y + x);
      const sulcus = Math.sin(u + 1.4 * Math.sin(w)) * Math.cos(v)
         + Math.sin(w + Math.sin(v)) * Math.cos(u) + Math.sin(v + .2 * side) * Math.cos(w);
      const groove = lower ? Math.sin(25 * y + 2 * z) : sulcus;
      const ridge = 1 - Math.exp(-3 * groove * groove);
      const fissure = Math.exp(-110 * (y + .26 + .18 * z + .06 * Math.sin(w)) ** 2);
      const scale = lower ? .95 + ridge * .05 : .89 + .11 * ridge - .055 * fissure;
      folds[i] = ridge * (lower ? .72 : 1 - .6 * fissure);
      if (lower) vertices.setXYZ(i, side * .47 + .49 * x * scale, .74 + .45 * y * scale, -.83 + .7 * z * scale);
      else {
         const inner = side * x < 0;
         const medial = inner ? side * ((1 + side * x) ** 3 - 1) : x;
         const width = inner ? 1 - (1 - scale) * .18 : scale;
         vertices.setXYZ(i, side * .84 + .83 * medial * width, 1.85 + (1.24 * y + .12 * z) * scale,
            1.86 * z * scale + .08 * y);
      }
   }
   mesh.setAttribute("ridge", new BufferAttribute(folds, 1));
   mesh.computeVertexNormals();
   return mesh;
}

const vertexShader = `
   attribute float ridge;
   varying float light;
   void main() {
      vec3 n = normalize(normalMatrix * normal);
      light = (.24 + .76 * ridge) * (.36 + .64 * max(0., dot(n, normalize(vec3(-.4,.55,.8)))));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
   }`;

const fragmentShader = `
   varying float light;
   void main() {
      vec2 cell = gl_FragCoord.xy / 11.;
      vec2 p = fract(cell) - .5;
      p.y = -p.y;
      float bit = step(.5, fract(sin(dot(floor(cell), vec2(17.3, 53.7))) * 4317.1));
      float zero = abs(length(p * vec2(1.55,1.)) - .31) - .07;
      float one = min(max(abs(p.x) - .06, abs(p.y) - .36),
         max(abs(p.x + .08) - .11, abs(p.y + .29 + .68 * p.x) - .052));
      float glyph = 1. - smoothstep(-.055, .055, mix(zero, one, bit));
      vec3 ink = mix(vec3(.22,.10,.09), vec3(1.3,1.08,.86), pow(light,.72));
      gl_FragColor = vec4(vec3(.038,.032,.045) + ink * (.27 + .86 * glyph), 1.);
   }`;

export default function BrainLabMesh() {
   const pieces = useMemo(() => [-1, 1].flatMap(side => [cortex(side, false), cortex(side, true)]), []);
   return <group>
      {pieces.map(geometry => <mesh key={geometry.uuid} geometry={geometry}>
         <shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} />
      </mesh>)}
      <mesh position={[0, .68, -.24]} rotation={[.32, 0, 0]}>
         <cylinderGeometry args={[.32, .17, 1.25, 24]} />
         <meshStandardMaterial color="#573735" />
      </mesh>
   </group>;
}
