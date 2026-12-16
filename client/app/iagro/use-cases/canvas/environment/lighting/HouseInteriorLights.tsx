import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import { PointLight, Vector3, type Group } from "three";
import type { HouseRoomSettings } from "../../state/houseInterior";

/** Local fill and fire bounce travel with the house and fade with its cutaway. */
export default function HouseInteriorLights({ settings, reveal }: { settings: HouseRoomSettings; reveal: RefObject<Group | null> }) {
   const warm = useRef<PointLight>(null), fire = useRef<PointLight>(null);
   const scale = useRef(new Vector3());
   useFrame(({ clock }) => {
      const root = reveal.current;
      if (!root) return;
      const amount = root.userData.opacity ?? 1;
      root.getWorldScale(scale.current);
      const power = scale.current.x ** 2 * amount;
      if (warm.current) warm.current.intensity = settings.warmth * 6 * power;
      const t = clock.elapsedTime;
      if (fire.current) fire.current.intensity = settings.fire * (3.5 + Math.sin(t * 11) * 0.4 + Math.sin(t * 17.3) * 0.25) * power;
   });
   return <>
      <pointLight ref={warm} position={[0.3, 2.65, 0.8]} color="#ffce8d" intensity={0} decay={2} />
      <pointLight ref={fire} position={[0.47, 0.65, -1.05]} color="#ff9c27" intensity={0} decay={2} />
   </>;
}
