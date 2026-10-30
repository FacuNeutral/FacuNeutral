import { MeshStandardMaterial } from "three";
import { tintGrassDecoration } from "../state/terrainTextureTuning";

/** Local-space pigment follows each instanced stone, independent of camera and sunlight. */
export function paintedStoneMaterial(roughness = 0.95) {
   const material = new MeshStandardMaterial({ vertexColors: true, roughness });
   material.onBeforeCompile = shader => {
      shader.vertexShader = `varying vec3 vStonePaint;\n${shader.vertexShader}`.replace(
         "#include <begin_vertex>", "#include <begin_vertex>\nvStonePaint = position;");
      shader.fragmentShader = `varying vec3 vStonePaint;\n${shader.fragmentShader}`.replace(
         "#include <color_fragment>", `#include <color_fragment>
         vec3 p = vStonePaint;
         float flow = p.x * 0.7 + p.y * 0.35 + sin(p.z * 7.0) * 0.05;
         float broad = sin(flow * 13.0 + sin(p.y * 9.0));
         float pigment = smoothstep(0.25, 0.8, sin(flow * 54.0 + sin(p.z * 19.0)));
         float bristle = smoothstep(0.91, 0.99, sin(flow * 154.0)) * pigment;
         diffuseColor.rgb *= 0.96 + broad * 0.035 + pigment * 0.055;
         diffuseColor.rgb += vec3(0.035, 0.028, 0.018) * bristle;
      `);
   };
   material.customProgramCacheKey = () => "painted-stone-v1";
   return tintGrassDecoration(material);
}
