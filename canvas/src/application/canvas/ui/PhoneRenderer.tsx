import { Environment, Lightformer } from "@react-three/drei";

/** Metals need reflected studio surfaces as well as direct illumination. */
export function PhoneStudio() {
   return <>
      <ambientLight intensity={1.6} /><directionalLight position={[300, 500, 600]} intensity={4} />
      <Environment resolution={64} frames={1}>
         <Lightformer position={[0, 5, -5]} scale={[10, 3, 1]} intensity={4} />
         <Lightformer position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[3, 12, 1]} intensity={3} />
         <Lightformer position={[5, 0, 2]} rotation-y={-Math.PI / 2} scale={[3, 12, 1]} intensity={2} color="#bdcfdf" />
      </Environment>
   </>;
}
