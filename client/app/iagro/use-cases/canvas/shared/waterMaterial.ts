import { DoubleSide, MeshStandardMaterial } from "three";
import { tuneTerrainMaterial } from "../state/terrainTextureTuning";

/** One animated palette for lakes, reservoirs and drinking containers. */
export function createWaterMaterial(palette: "tuned" | "original" = "tuned") {
   const time = { value: 0 };
   const water = new MeshStandardMaterial({ roughness: 0.22, metalness: 0.04, transparent: true, opacity: 0.70, depthWrite: false });
   water.userData.flowUniform = time;
   water.onBeforeCompile = shader => {
      shader.uniforms.riverTime = time;
      shader.vertexShader = "uniform float riverTime;\nvarying vec3 riverWorld;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
         vec4 waterPosition = vec4(position, 1.0);
         #ifdef USE_INSTANCING
            waterPosition = instanceMatrix * waterPosition;
         #endif
         riverWorld = (modelMatrix * waterPosition).xyz;
         if (normal.y > 0.5) transformed.y += 0.009 * sin(riverWorld.x * 3.1 + riverWorld.z * 2.3 - riverTime * 1.7);
      `);
      shader.fragmentShader = `uniform float riverTime;
         varying vec3 riverWorld;
         vec2 riverHash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1,311.7)), dot(p,vec2(269.5,183.3)))) * 43758.5453); }
         vec3 riverCells(vec2 p) {
            vec2 cell = floor(p), f = fract(p); float nearD = 9.0; float farD = 9.0; float tint = 0.0;
            for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) {
               vec2 offset = vec2(float(x), float(y)); vec2 hash = riverHash(cell + offset);
               vec2 site = offset + 0.5 + 0.3 * sin(riverTime * 0.65 + 6.2831 * hash);
               float d = length(site - f);
               if (d < nearD) { farD = nearD; nearD = d; tint = hash.x; } else farD = min(farD, d);
            }
            return vec3(nearD, farD, tint);
         }
      ` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
         // World-space cells remain continuous at every modular seam.
         vec2 flow = riverWorld.xz * 3.0 - riverTime * vec2(0.02, 0.19);
         vec3 cells = riverCells(flow);
         float edge = 1.0 - smoothstep(0.008, 0.035, cells.y - cells.x);
         float foam = edge * smoothstep(0.18, 0.6, sin(flow.x * 0.7 + flow.y * 0.9) * 0.5 + 0.5);
         diffuseColor.rgb = mix(vec3(0.005, 0.28, 0.63), vec3(0.015, 0.68, 0.86), cells.z);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.83, 0.98, 1.0), foam * 0.45);
         diffuseColor.a = mix(0.66, 0.93, foam);
      `);
   };
   water.customProgramCacheKey = () => "illustrated-water-v3";
   water.userData.textureGroup = "water";
   water.side = DoubleSide;
   return palette === "original" ? water : tuneTerrainMaterial(water, "water");
}

export function setWaterTime(material: MeshStandardMaterial, seconds: number) {
   material.userData.flowUniform.value = seconds;
}
