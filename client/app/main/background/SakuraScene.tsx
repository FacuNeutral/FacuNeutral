import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { Color, InstancedMesh, Mesh, type MeshBasicMaterial, NearestFilter, Object3D, OrthographicCamera, PlaneGeometry, ShaderMaterial, Vector2, WebGLRenderTarget } from "three";
import { randomStream } from "./randomStream";
import { FujiLandscape } from "./FujiLandscape";
import type { Scenery } from "./useLabPreferences";
import { treePose } from "./treePose";

// Sample the depth-tested render once per character cell. The glyph's pigment
// comes from the visible surface, including the reflected scene below the shore.
const fragmentShader = `
   uniform sampler2D frame;
   uniform float travel;
   uniform vec2 cells;
   uniform float time;
   uniform float phase;
   uniform float density;
   uniform bool landscape;
   varying vec2 uvScreen;
   float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * .1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
   }
   void main() {
      vec2 grid = uvScreen * cells;
      vec2 id = floor(grid);
      vec2 p = fract(grid) - .5;
      float zero = abs(length(p * vec2(1.12,1.)) - .30) - .064;
      float stem = max(abs(p.x) - .08, abs(p.y) - .34);
      float flag = max(abs(p.x + .1) - .145, abs(p.y - .26 - .68 * p.x) - .06);
      float shift = step(.85, hash(id + 17.)) * step(.5, travel) * floor(time * 2.);
      float bit = step(.5, hash(id + phase + shift));
      float d = mix(zero, min(stem,flag),bit);
      if (!landscape) d -= .018;
      float aa = min(.094, .55 * length(fwidth(grid)));
      float ink = 1. - smoothstep(-aa, aa, d);
      if (hash(id + 31.7) >= density || ink <= 0.) discard;
      vec2 uv = (id + .5) / cells;
      float wave = sin(uv.y * 244. + time * 1.6 + 5. * uv.x);
      vec2 ripple = vec2(wave * max(.34 - uv.y, 0.) * .052, 0.);
      if (landscape) uv += ripple * (1. - .38 * travel);
      vec4 sampleColor = texture2D(frame, uv);
      if (!landscape && sampleColor.a == 0.) discard;
      vec3 dusk = mix(vec3(.94,.29,.15), vec3(.085,.028,.17), smoothstep(.39,.94,uvScreen.y));
      dusk = mix(dusk, vec3(.009,.006,.04), smoothstep(.78,1.,uvScreen.y));
      vec3 pigment = sampleColor.rgb + (1. - sampleColor.a) * dusk;
      vec3 color = pigment * mix(.26, 2.1, sampleColor.a);
      if (travel > 0.) {
         float arrival = smoothstep(.4, 1., travel);
         float shore = (1. - smoothstep(.22, .35, uv.y)) * (1. - smoothstep(.13,.37,abs(uv.x-.5)));
         float glint = smoothstep(.54, 1., wave) * hash(vec2(id.y, floor(id.x / 8.)));
         color += arrival * shore * (.038 + .22 * glint) * vec3(.45,.72,1.);
         float foliage = smoothstep(.008, .09, sampleColor.g - sampleColor.r);
         color *= 1. + arrival * foliage * 1.8;
      }
      gl_FragColor = vec4(color, ink);
      #include <colorspace_fragment>
      gl_FragColor.rgb *= ink;
   }
`;

export function BinaryPass({ settings, elapsed, ascent }: {
   ascent?: { current: number };
   settings: Pick<Scenery, "size" | "density" | "animateBits">;
   elapsed?: { current: number };
}) {
   const pass = useMemo(() => {
      const target = new WebGLRenderTarget(1, 1, { minFilter: NearestFilter, magFilter: NearestFilter });
      const uniforms = {
         travel: { value: 0 },
         frame: { value: target.texture }, cells: { value: new Vector2() },
         time: { value: 0 }, phase: { value: 0 }, density: { value: 1 },
         landscape: { value: !!elapsed },
      };
      const material = new ShaderMaterial({
         uniforms, fragmentShader, depthTest: false, depthWrite: false,
         vertexShader: "varying vec2 uvScreen; void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}",
      });
      const update = (width: number, height: number, time: number, density: number, animate: boolean, travel: number) => {
         target.setSize(width * 3, height * 3);
         uniforms.cells.value.set(width, height);
         uniforms.density.value = density / 100;
         uniforms.time.value = time;
         uniforms.travel.value = travel;
         uniforms.phase.value = animate ? Math.floor(time * 4) : 0;
      };
      return { target, uniforms, update, quad: new Mesh(new PlaneGeometry(2, 2), material), camera: new OrthographicCamera() };
   }, [elapsed]);
   useEffect(() => () => {
      pass.target.dispose();
      pass.quad.material.dispose();
      pass.quad.geometry.dispose();
   }, [pass]);
   useFrame(({ gl, camera, scene, size }) => {
      const { target, quad } = pass;
      const cell = settings.size;
      const width = Math.ceil(size.width / (.72 * cell));
      const height = Math.ceil(size.height / cell);
      pass.update(width, height, elapsed?.current ?? 0, settings.density, settings.animateBits, ascent?.current ?? 0);
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      gl.render(quad, pass.camera);
   }, 1);
   return null;
}

function World({ showcase, settings, still }: { showcase: boolean; settings: Scenery; still: boolean }) {
   const aspect = useThree(state => state.size.width / state.size.height);
   const gl = useThree(state => state.gl);
   const invalidate = useThree(state => state.invalidate);
   const ascent = useRef(0);
   useEffect(() => {
      const gallery = gl.domElement.closest<HTMLElement>(".portfolio-gallery");
      const cover = gallery?.querySelector<HTMLElement>("#portada");
      if (!gallery || !cover) return;
      let end = 1;
      const sync = () => {
         const fraction = Math.min(1, Math.max(0, 1 - (end - gallery.scrollTop) / Math.max(1, gallery.clientHeight)));
         ascent.current = still ? Number(fraction >= .5) : fraction;
         invalidate();
      };
      const resize = new ResizeObserver(() => {
         end = cover.offsetHeight;
         sync();
      });
      resize.observe(cover);
      resize.observe(gallery);
      gallery.addEventListener("scroll", sync, { passive: true });
      return () => {
         resize.disconnect();
         gallery.removeEventListener("scroll", sync);
      };
   }, [ascent, gl, invalidate, still]);
   const snow = useRef<InstancedMesh<PlaneGeometry, MeshBasicMaterial>>(null);
   const petals = useRef<InstancedMesh>(null);
   const aim = useRef(new Vector2());
   const parallax = useMemo(() => new Vector2(), []);
   const elapsed = useRef(0);
   const pose = useMemo(() => treePose(aspect, showcase, settings.lean), [aspect, showcase, settings.lean]);
   const particle = useMemo(() => new Object3D(), []);
   const seeds = useMemo(() => {
      const random = randomStream(241);
      return Array.from({ length: 95 }, () => ({
         start: random(), depth: random(), speed: .05 + random() * .06, offset: random(), drift: random(),
      }));
   }, []);
   useEffect(() => {
      const move = (event: PointerEvent) => {
         if (event.pointerType === "mouse") aim.current.set(event.clientX / innerWidth - .5, .5 - event.clientY / innerHeight);
      };
      window.addEventListener("pointermove", move);
      return () => window.removeEventListener("pointermove", move);
   }, []);
   useFrame(({ camera, size }, delta) => {
      if (!still) elapsed.current += Math.min(delta, .1) * settings.speed;
      const t = elapsed.current;
      const ease = still ? 1 : 1 - Math.exp(-delta * 4);
      parallax.lerp(aim.current, ease);
      // Follow the right bank and settle above the water facing the summit.
      // Both directions sample the same path, independent of frame rate.
      const lift = Math.max(0, Math.min(1, (1 - aspect) * 2));
      const tFlight = ascent.current;
      const flight = tFlight * (1.35 - .35 * tFlight);
      const right = 3.32 * aspect * flight;
      const rise = -.85 * flight + .28 * Math.sin(Math.PI * flight);
      const pointer = still ? 0 : 1 - flight;
      // Keep the peak above the timeline and the lake in the lower third.
      const pitch = lift * 1.48 * (1 - flight) + 1.08 * flight;
      camera.position.set(right + pointer * parallax.x * .096, 2 + rise + pointer * parallax.y * .034, 10 - 5.4 * flight);
      camera.lookAt(right, 2 + rise + pitch, camera.position.z - 15);
      const flakes = snow.current!;
      flakes.visible = flight > .44;
      if (flakes.visible) {
         const count = Math.min(seeds.length, Math.ceil(32 * aspect));
         flakes.count = count;
         flakes.material.opacity = .54 * Math.min(1, (flight - .44) / .42);
         for (let i = 0; i < count; i++) {
            const { start, depth, speed, offset, drift } = seeds[i];
            const age = ((i + start) / count + t * speed * .48) % 1;
            const z = 2.8 - depth * 4.2;
            const span = (4.6 - z) * 2 * Math.tan(Math.PI / 8);
            const x = 3.32 * aspect + span * ((offset - .5) * aspect + .035 * Math.sin(t * .48 + i));
            particle.position.set(x, 1.15 + span * (.68 - age * 1.19), z);
            particle.quaternion.copy(camera.quaternion);
            const cell = span * settings.size / size.height;
            particle.scale.set(.72 * cell * (1 + drift * .6), cell, 1);
            particle.updateMatrix();
            flakes.setMatrixAt(i, particle.matrix);
         }
         flakes.instanceMatrix.needsUpdate = true;
      }
      const mesh = petals.current!;
      mesh.visible = ascent.current < 1;
      const { angle, scale, origin } = pose;
      seeds.forEach(({ start, depth, speed, offset, drift }, i) => {
         const age = (start + t * speed) % 1;
         const spin = age * 21 + i;
         const u = 1.29 + offset * 2.78;
         const v = 1.65 + depth;
         const x = origin.x + (u * Math.cos(angle) - v * Math.sin(angle)) * scale + age * (.8 + drift * 5) * aspect;
         const y = origin.y + (u * Math.sin(angle) + v * Math.cos(angle)) * scale - age * 4.3;
         particle.position.set(x + .23 * Math.sin(spin), y + .1 * Math.cos(spin), 4 + depth * 2.6 * age + .23 * Math.sin(spin));
         particle.rotation.set(spin, spin * .62, spin * 1.36);
         particle.scale.set(.075, .018, .039).multiplyScalar(Math.min(1, age * 14, (1 - age) * 14));
         particle.updateMatrix();
         mesh.setMatrixAt(i, particle.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
   }, -1);
   return <>
      <hemisphereLight args={["#ffe1fa", "#874ba6", 1.6]} />
      <directionalLight position={[-9, 6, 3]} color="#ffbe99" intensity={3.2} />
      <FujiLandscape elapsed={elapsed} aspect={aspect} showcase={showcase} lean={settings.lean} />
      <instancedMesh ref={snow} args={[undefined, undefined, seeds.length]} frustumCulled={false} renderOrder={1}>
         <planeGeometry />
         <meshBasicMaterial color="#f1eaff" transparent depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={petals} args={[undefined, undefined, seeds.length]} frustumCulled={false}>
         <icosahedronGeometry args={[1, 0]} />
         <meshBasicMaterial color={new Color("#ff689b").multiplyScalar(1.6)} />
      </instancedMesh>
      <BinaryPass settings={settings} elapsed={elapsed} ascent={ascent} />
   </>;
}

export default function SakuraScene({ showcase, settings }: { showcase: boolean; settings: Scenery }) {
   const scene = useRef<HTMLDivElement>(null);
   const [visible, setVisible] = useState(false);
   useEffect(() => {
      const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
      observer.observe(scene.current!);
      return () => observer.disconnect();
   }, []);
   const [still, setStill] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
   useEffect(() => {
      const query = matchMedia("(prefers-reduced-motion: reduce)");
      const change = () => setStill(query.matches);
      query.addEventListener("change", change);
      return () => query.removeEventListener("change", change);
   }, []);
   return <div ref={scene} className="sakura-scene" aria-hidden="true"
      style={{ opacity: settings.opacity / 100, filter: `saturate(${settings.saturation}%)` }}>
      <Canvas camera={{ position: [0, 2, 10], fov: 45, near: .1, far: 55 }}
         frameloop={still || !visible ? "demand" : "always"} dpr={[1, 1.5]} gl={{ alpha: true, antialias: false }}>
         <World showcase={showcase} settings={settings} still={still} />
      </Canvas>
   </div>;
}
