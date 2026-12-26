import type { MeshStandardMaterial } from "three";

// Texture coordinates follow the original cone. A change in camera angle
// cannot move the snowline, rock strata or switchbacks across its faces.
export function fujiSurface(detail: { value: number }): MeshStandardMaterial["onBeforeCompile"] {
   return shader => {
      shader.uniforms.fujiDetail = detail;
      shader.vertexShader = "varying vec3 volcanoPoint;\n" + shader.vertexShader.replace(
         "#include <begin_vertex>", "#include <begin_vertex>\nvolcanoPoint = position;",
      );
      shader.fragmentShader = `
         varying vec3 volcanoPoint;
         uniform float fujiDetail;
         float grit(vec2 p) {
            vec2 q = floor(p);
            vec2 f = fract(p);
            f = f*f*(3.-2.*f);
            vec4 n = fract(sin(dot(q,vec2(17.,71.)) + vec4(0.,17.,71.,88.))*4375.54);
            return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
         }
      ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
         if (fujiDetail > 0.) {
            float slope = 1. - volcanoPoint.y / 6.1;
            float azimuth = atan(volcanoPoint.x, volcanoPoint.z / .74);
            vec2 uv = vec2(azimuth, slope);
            float gravel = grit(uv * vec2(124.,175.));
            float strata = grit(uv * vec2(37.,12.) + gravel*.36);
            float ridge = grit(uv * vec2(14.,4.) + strata*.5);
            float frost = .21 + .29*ridge - .18*strata + .08*gravel;
            float snow = smoothstep(slope-.03, slope+.03, frost);
            vec3 stone = mix(vec3(.025,.009,.045), vec3(.46,.14,.21), strata*ridge + .16*gravel);
            vec3 ice = mix(vec3(.22,.13,.32), vec3(1.,.78,.69), strata);
            vec3 surface = mix(stone, ice, snow);
            // Winding footpath with a light snow bank and exposed gravel.
            float bend = asin(.98*sin(38.*slope + .8)) * .17 + .014*(gravel-.5);
            float road = abs(azimuth + .04 + bend);
            float fork = abs(azimuth + .04 + bend - .32*sin(19.*(slope-.34)));
            if (slope > .34 && slope < .50535) road = min(road, fork * 1.9);
            float width = .009 + .038*slope;
            float edge = smoothstep(.18,.29,slope);
            surface = mix(surface, vec3(1.,.82,.75), edge * (1.-smoothstep(width,width+.026,road)));
            surface = mix(surface, vec3(.29,.12,.09)*(.55+gravel), edge * (1.-smoothstep(.0,width,road)));
            outgoingLight = mix(outgoingLight, surface * (.68 + .65*max(0.,-normal.x)), fujiDetail);
         }
         #include <opaque_fragment>
      `);
   };
}
