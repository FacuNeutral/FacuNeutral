import { lazy, Suspense, useEffect, useRef } from "react";
import { addAfterEffect, Canvas, useFrame, useThree } from "@react-three/fiber";
import { NoToneMapping } from "three";
import { BinaryPass } from "./SakuraScene";

const Farm = lazy(() => import("./FarmPreview"));
const City = lazy(() => import("./CityPreview"));

type PreviewProps = { farm: boolean; playing: boolean; binary: boolean; ready: () => void };

// Sample after the final render pass, before the browser clears the WebGL buffer.
function AmbientLight() {
   const source = useThree(state => state.gl.domElement);
   useEffect(() => {
      const target = source.closest("a")?.querySelector<HTMLCanvasElement>(".bg-featured-fill canvas");
      const context = target?.getContext("2d");
      if (!context) return;
      let next = 0;
      const unsubscribe = addAfterEffect(time => {
         if (time < next || !source.width || !source.height) return;
         next = time + 125;
         context.drawImage(source, 0, 0, target.width, target.height);
      });
      return () => {
         unsubscribe();
         context.clearRect(0, 0, target.width, target.height);
      };
   }, [source]);
   return null;
}

function Camera({ farm, binary, playing, ready }: PreviewProps) {
   const frames = useRef(0);
   const framing = useRef(Number(binary));
   const invalidate = useThree(state => state.invalidate);
   useEffect(() => {
      if (!binary || !playing) return;
      const timer = window.setInterval(() => invalidate(), 1000 / 12);
      return () => window.clearInterval(timer);
   }, [binary, playing, invalidate]);
   useFrame(({ camera, size, clock }, delta) => {
      const remaining = Number(binary) - framing.current;
      framing.current += Math.abs(remaining) < .002 ? remaining : remaining * (1 - Math.exp(-14 * Math.min(delta, .08)));
      const angle = farm ? .51 : 1.04;
      const height = farm ? .86 : .42;
      const pan = Math.sin(clock.elapsedTime * .62) * (farm ? .2 : .45);
      const zoom = Math.max(size.height / (farm ? 5.4 : 5.6),
         Math.min(size.height / (farm ? 3.48 : 4.85), size.width / (farm ? 2.68 : 3.45))) * (1 - .13 * framing.current);
      const offset = -.17 * size.width / zoom * framing.current;
      camera.position.set(pan + offset, height + 7 * Math.sin(angle), 7 * Math.cos(angle));
      camera.lookAt(offset, height, 0);
      if (camera.zoom !== zoom) {
         camera.zoom = zoom;
         camera.updateProjectionMatrix();
      }
      if (++frames.current === 5) ready();
   });
   return null;
}

export default function LivePreview({ farm, playing, binary, ready, digitSize }: PreviewProps & { digitSize: number }) {
   return <Canvas orthographic shadows dpr={[2, 2.25]} frameloop={!playing ? "never" : binary ? "demand" : "always"}
      gl={{ antialias: true, toneMapping: NoToneMapping }} style={{ pointerEvents: "none" }}>
      <Suspense fallback={null}>
         <Camera farm={farm} binary={binary} playing={playing} ready={ready} />
         <hemisphereLight args={[farm ? "#fff1fa" : "#fff2ff", farm ? "#ffc7ce" : "#d1bdff", farm ? 1.6 : 1.19]} />
         <directionalLight position={[-4, 5, 3]} intensity={farm ? 3.2 : 2.95} color={farm ? "#ffd5dd" : "#ffe6ff"}
            castShadow shadow-bias={-.0004} shadow-normalBias={.013} shadow-mapSize={[512,512]}
            shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3} />
         {farm ? <Farm binary={binary} /> : <City />}
         {playing && !binary && <AmbientLight />}
         {binary && <BinaryPass settings={{ size: digitSize, density: 100, animateBits: false }} />}
      </Suspense>
   </Canvas>;
}

