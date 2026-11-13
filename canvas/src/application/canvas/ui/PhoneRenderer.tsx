import { useEffect, useRef, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import type { Group } from "three";
import PhoneModel from "../objects/primary/phone/PhoneModel";

export interface DevicePose { y: number; rotation: number; tilt: number }

function AnimatedPhone({ pose, width, height, onReady }: { pose: RefObject<DevicePose>; width: number; height: number; onReady: () => void }) {
   const group = useRef<Group>(null);
   useEffect(onReady, [onReady]);
   useFrame(() => {
      if (!group.current) return;
      group.current.position.y = -pose.current.y;
      group.current.rotation.set(pose.current.tilt, -pose.current.rotation, 0, "YXZ");
   });
   return <group ref={group} scale={100}><PhoneModel width={width / 100} height={height / 100} /></group>;
}

export default function PhoneRenderer(props: { pose: RefObject<DevicePose>; width: number; height: number; onReady: () => void }) {
   const renderHeight = props.height + window.innerHeight * 2;
   return <Canvas camera={{ position: [0, 0, 1400], fov: 2 * Math.atan(renderHeight / (2 * 1400)) * 180 / Math.PI, near: 1, far: 5000 }} dpr={[1, 1.5]} gl={{ alpha: true, antialias: true }} fallback={<RendererFallback onReady={props.onReady} />}>
      <PhoneStudio />
      <AnimatedPhone {...props} />
   </Canvas>;
}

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

export function RendererFallback({ onReady }: { onReady: () => void }) {
   useEffect(onReady, [onReady]);
   return null;
}
