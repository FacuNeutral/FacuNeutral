import { useEffect, useState } from "react";
import { DoubleSide, Mesh, ShaderMaterial } from "three";
import { portraitSurface } from "@/main/background/particles";
import { loadSolid, solidFragment, solidVertex } from "@/main/background/solid";
import depthUrl from "@/main/assets/bg/depth.bin?url";

export default function PortraitLabMesh() {
   const [portrait, setPortrait] = useState<Mesh>();
   useEffect(() => {
      const controller = new AbortController();
      const { signal } = controller;
      async function load() {
         const response = await fetch(depthUrl, { signal });
         if (!response.ok) throw new Error("Unable to load portrait surface");
         const { mesh } = portraitSurface(await response.arrayBuffer());
         signal.addEventListener("abort", () => mesh.dispose(), { once: true });
         const albedo = await loadSolid(mesh, signal);
         signal.throwIfAborted();
         const material = new ShaderMaterial({
            uniforms: { albedo: { value: albedo }, blink: { value: 0 } },
            side: DoubleSide,
            vertexShader: `
               mat2 neckRotation(vec3 p) { return mat2(1.); }
               vec4 projectPose(vec3 p) { return projectionMatrix * modelViewMatrix * vec4(p, 1.); }
            ` + solidVertex,
            fragmentShader: solidFragment,
         });
         signal.addEventListener("abort", () => material.dispose(), { once: true });
         mesh.computeBoundingBox();
         const model = new Mesh(mesh, material);
         model.scale.setScalar(.008);
         model.position.y = -mesh.boundingBox!.min.y * model.scale.y;
         setPortrait(model);
      }
      load().catch(error => { if (!signal.aborted) console.error(error); });
      return () => controller.abort();
   }, []);
   return portrait ? <primitive object={portrait} /> : null;
}
