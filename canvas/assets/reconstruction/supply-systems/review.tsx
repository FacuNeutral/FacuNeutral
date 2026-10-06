import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useThree } from "@react-three/fiber";
import { Box3, Vector3, type OrthographicCamera } from "three";
import CanvasViewport from "../../../src/application/canvas/core/CanvasViewport";
import SupplySystem from "../../../src/application/canvas/scene/assemblies/SupplySystem";
import { TankAndBase, SupplyContainer } from "../../../src/application/canvas/objects/primary/supply-system/SupplySystem";
import type { SupplyVariant } from "../../../src/application/canvas/objects/primary/supply-system/SupplySystem.types";

interface ReviewState { part: "tank" | "container" | "assembly"; variant: SupplyVariant; level: number; azimuth: number }
declare global {
   interface Window {
      supplyReview: { show: (patch: Partial<ReviewState>) => void; measure?: () => unknown };
   }
}
export function ReviewCamera({ state }: { state: ReviewState }) {
   const { camera, controls, scene } = useThree();
   useEffect(() => {
      const target = new Vector3(0, state.part === "container" ? 0.35 : 1.9, 0);
      const angle = state.azimuth * Math.PI / 180;
      camera.position.set(target.x + Math.cos(angle) * 8, target.y + 6, target.z + Math.sin(angle) * 8);
      camera.lookAt(target);
      // eslint-disable-next-line react-hooks/immutability -- R3F owns an imperative Three.js camera.
      (camera as OrthographicCamera).zoom = state.part === "container" ? 210 : 145;
      camera.updateProjectionMatrix();
      if (controls && "target" in controls) {
         (controls.target as Vector3).copy(target);
         (controls as unknown as { update: () => void }).update();
      }
      window.supplyReview.measure = () => {
         const root = scene.children.find(child => child.name === "review-object")!;
         const parts: string[] = [];
         root.traverse(child => { if (child.name) parts.push(child.name); });
         return { bounds: new Box3().setFromObject(root), parts };
      };
   }, [camera, controls, scene, state]);
   return null;
}
export function Review() {
   const [state, setState] = useState<ReviewState>({ part: "assembly", variant: "water", level: 0.7, azimuth: 45 });
   useEffect(() => { window.supplyReview = { show: patch => setState(current => ({ ...current, ...patch })) }; }, []);
   return <div style={{ width: "100vw", height: "100vh" }}><CanvasViewport>
      <color attach="background" args={["#ffffff"]} />
      <hemisphereLight args={["#ffffff", "#d2bd99", 2.5]} />
      <directionalLight position={[-3, 7, 5]} intensity={3} />
      <group name="review-object">
         {state.part === "assembly" ? <SupplySystem variant={state.variant} tankLevel={state.level} containerLevel={state.level} />
            : state.part === "tank" ? <TankAndBase variant={state.variant} level={state.level} />
            : <SupplyContainer variant={state.variant} level={state.level} />}
      </group>
      <ReviewCamera state={state} />
   </CanvasViewport></div>;
}
createRoot(document.getElementById("root")!).render(<Review />);
