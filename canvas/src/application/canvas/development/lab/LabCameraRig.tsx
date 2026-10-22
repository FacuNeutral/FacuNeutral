//* @type Component
//* @context Canvas
//* @utility Camera rig of the model test lab: points the orthographic camera along the chosen view and zooms in as far as the model allows.

import { useEffect, useRef, type RefObject } from "react";
import { Box3, Vector3, type Group, type OrthographicCamera } from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { LAB_VIEWS, type LabViewId } from "./labCatalog";

const FILL = 0.88;
const DISTANCE = 60;
// Models such as the GLB entities load asynchronously, so the framing is repeated.
const REFIT_DELAYS = [0, 250, 900, 2000];

export default function LabCameraRig({ target, view, revision, modelKey }: { target: RefObject<Group | null>; view: LabViewId; revision: number; modelKey: string }) {
   const camera = useThree((state) => state.camera) as OrthographicCamera;
   const controls = useThree((state) => state.controls) as OrbitControlsImpl | null;
   const size = useThree((state) => state.size);
   const pendingFit = useRef<(() => boolean) | null>(null);
   useFrame(() => {
      if (pendingFit.current?.()) pendingFit.current = null;
   });

   useEffect(() => {
      const direction = new Vector3(...LAB_VIEWS.find((entry) => entry.id === view)!.direction).normalize();
      const fit = () => {
         const group = target.current;
         if (!group) return false;
         const box = new Box3().setFromObject(group);
         if (box.isEmpty()) return false;
         const center = box.getCenter(new Vector3());
         camera.position.copy(center).addScaledVector(direction, DISTANCE);
         camera.lookAt(center);
         camera.updateMatrixWorld();
         const inverse = camera.matrixWorldInverse;
         const min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
         for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
            const point = new Vector3(x, y, z).applyMatrix4(inverse);
            min.min(point); max.max(point);
         }
         const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
         const shift = right.multiplyScalar((min.x + max.x) / 2).add(up.multiplyScalar((min.y + max.y) / 2));
         const focus = center.clone().add(shift);
         camera.position.add(shift);
         camera.zoom = Math.min(size.width / Math.max(max.x - min.x, 0.05), size.height / Math.max(max.y - min.y, 0.05)) * FILL;
         camera.updateProjectionMatrix();
         if (controls) { controls.target.copy(focus); controls.update(); }
         return true;
      };
      // Apply framing immediately before a real frame, including after a suspended GLB mounts.
      pendingFit.current = fit;
      const timers = REFIT_DELAYS.map((delay) => window.setTimeout(fit, delay));
      return () => { pendingFit.current = null; timers.forEach(window.clearTimeout); };
   }, [camera, controls, size.width, size.height, target, view, revision, modelKey]);

   return null;
}
