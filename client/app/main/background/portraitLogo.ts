import { colors, facets, vertices } from "./diamond";

// Project the same facets for the solid cursor and the transparent reveal.
export function paintLogo(ctx: CanvasRenderingContext2D, time: number, absorption: number, radius: number, wireframe?: string) {
   const depthMotion = wireframe ? 0 : 1 - absorption;
   const yaw = .48 * Math.sin(time * .0012) * depthMotion;
   const pitch = .16 * Math.cos(time * .0012) * depthMotion;
   const projected = vertices.map(([x, y, z]) => {
      const depth = z * Math.cos(yaw) - x * Math.sin(yaw);
      return [(x * Math.cos(yaw) + z * Math.sin(yaw)) * radius,
         (depth * Math.sin(pitch) - y * Math.cos(pitch)) * radius];
   });
   for (const [index, face] of facets.entries()) {
      const [a, b, c] = face.map(i => projected[i]);
      if ((b[0] - a[0]) * (c[1] - a[1]) >= (b[1] - a[1]) * (c[0] - a[0])) continue;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.closePath();
      const shade = ctx.createLinearGradient(a[0], a[1], c[0], c[1]);
      shade.addColorStop(0, wireframe ? ["#ededed", "#aaa", "#555", "#ccc"][index % 4] : colors[index % 4]);
      shade.addColorStop(1, wireframe ? "#999" : ["#c0f77a", "#02b872", "#047a68", "#38f5ab"][index % 4]);
      ctx.fillStyle = shade;
      if (wireframe) {
         // Compensate for the canvas's 80% opacity to show the facets at 10%.
         ctx.save();
         ctx.globalAlpha = .1 / .8;
         ctx.fill();
         ctx.restore();
         ctx.strokeStyle = wireframe === "control" ? "#fff" : "#b6b6b6";
         ctx.lineWidth = 1.25;
      } else {
         ctx.fill();
         ctx.strokeStyle = "#ceffe940";
      }
      ctx.stroke();
   }
   if (!wireframe && absorption > 0) {
      ctx.globalAlpha = absorption * .44;
      ctx.beginPath();
      ctx.moveTo(0, -radius);
      ctx.lineTo(radius, 0);
      ctx.lineTo(0, radius);
      ctx.lineTo(-radius, 0);
      ctx.closePath();
      ctx.strokeStyle = "#80f7c8";
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      ctx.setLineDash([.1, 4]);
      ctx.stroke();
   }
}

