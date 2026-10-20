import { useMemo } from "react";
import { Line } from "@react-three/drei";
import { BoxGeometry, BufferGeometry, EdgesGeometry, Float32BufferAttribute } from "three";
import type { SceneObject } from "../data/scenarioSchema";
import { footprint, objectSlot } from "./config/editorPlacement";
import { sandboxDimensions } from "./config/sandboxSizing";

/** Only sparse edge buffers reach the GPU; original surfaces and textures never mount here. */
export function OptimizationOutlines({ objects, color, lineWidth = 2.5 }: { objects: SceneObject[]; color: string; lineWidth?: number }) {
   const points = useMemo(() => {
      const result: [number, number, number][] = [];
      for (const object of objects) {
         const b = footprint(object), d = sandboxDimensions(objectSlot(object));
         const height = Math.max(0.1, d.height * object.size);
         const width = Math.max(0.1, b.maxX - b.minX), depth = Math.max(0.1, b.maxZ - b.minZ);
         let envelope: BufferGeometry;
         if (object.object === "house") {
            const g = new BufferGeometry();
            // Five-point end caps and a ridge retain a house silhouette with just sixteen triangles.
            const x = width / 2, z = depth / 2, bottom = -height / 2, wall = height * 0.18, ridge = height / 2;
            g.setAttribute("position", new Float32BufferAttribute([
               -x,bottom,-z, x,bottom,-z, x,wall,-z, 0,ridge,-z, -x,wall,-z,
               -x,bottom,z, x,bottom,z, x,wall,z, 0,ridge,z, -x,wall,z,
            ], 3));
            g.setIndex([0,2,1, 0,4,2, 4,3,2, 5,6,7, 5,7,9, 9,7,8,
               0,1,6, 0,6,5, 1,2,7, 1,7,6, 2,3,8, 2,8,7, 3,4,9, 3,9,8, 4,0,5, 4,5,9]);
            g.computeVertexNormals();
            envelope = g;
         } else {
            envelope = new BoxGeometry(width, height, depth);
         }
         const edges = new EdgesGeometry(envelope, 20);
         const positions = edges.getAttribute("position");
         const x = object.position[0] + (b.minX + b.maxX) / 2;
         const y = object.position[1] + height / 2;
         const z = object.position[2] + (b.minZ + b.maxZ) / 2;
         for (let index = 0; index < positions.count; index++) {
            result.push([positions.getX(index) + x, positions.getY(index) + y, positions.getZ(index) + z]);
         }
         edges.dispose();
         envelope.dispose();
      }
      return result;
   }, [objects]);
   if (!points.length) return null;
   return <Line name="optimization-outlines" points={points} segments color={color} lineWidth={lineWidth}
      transparent={false} opacity={1} depthTest={false} depthWrite={false} toneMapped={false}
      frustumCulled={false} renderOrder={20} raycast={() => null} userData={{ outlineObjectIds: objects.map(object => object.id) }} />;
}

/** Model Test Lab adapter for the same batched line renderer used by complete scenarios. */
export function OptimizationGhost({ object, color }: { object: SceneObject; color: string }) {
   return <OptimizationOutlines objects={[object]} color={color} />;
}
