import { colors, facets, vertices } from "./diamond";

const highlights = ["#c0f77a", "#02b872", "#047a68", "#38f5ab"];

// The same timeline runs backwards when the pointer leaves a control.
export function paintLogo(ctx: CanvasRenderingContext2D, time: number, progress: number, radius: number, controlStroke: string | null, opacity = 1) {
   const yaw = .48 * Math.sin(time * .0012) * (1 - progress);
   const pitch = .16 * Math.cos(time * .0012) * (1 - progress);
   const gray = Math.max(0, Math.min(1, (progress - .35) / .3));
   const sheen = controlStroke && gray > 0
      ? ctx.createLinearGradient(-radius * .6, -radius, radius * .6, radius)
      : null;
   sheen?.addColorStop(0, "#ffffff1a");
   sheen?.addColorStop(.38, "#ffffff38");
   sheen?.addColorStop(.56, "#ffffff20");
   sheen?.addColorStop(1, "#ffffff16");
   const projected = vertices.map(([x, y, z]) => {
      const depth = z * Math.cos(yaw) - x * Math.sin(yaw);
      return [(x * Math.cos(yaw) + z * Math.sin(yaw)) * radius,
         (depth * Math.sin(pitch) - y * Math.cos(pitch)) * radius];
   });
   for (const [index, face] of facets.entries()) {
      const [a, b, c] = face.map(i => projected[i]);
      if ((b[0] - a[0]) * (c[1] - a[1]) >= (b[1] - a[1]) * (c[0] - a[0])) continue;
      const side = index % 4;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.closePath();
      if (gray < 1) {
         const shade = ctx.createLinearGradient(a[0], a[1], c[0], c[1]);
         shade.addColorStop(0, colors[side]);
         shade.addColorStop(1, highlights[side]);
         ctx.globalAlpha = (1 - gray) * opacity;
         ctx.fillStyle = shade;
         ctx.fill();
         ctx.strokeStyle = "#ceffe940";
         ctx.stroke();
      }
      if (gray > 0 && !controlStroke) {
         ctx.globalAlpha = gray * opacity;
         ctx.fillStyle = "#aaaaaa20";
         ctx.fill();
         ctx.strokeStyle = "#ccc";
         ctx.lineWidth = 1.25;
         ctx.stroke();
      }
      ctx.restore();
   }
   if (controlStroke && sheen) {
      // Stroke shared edges once, with the spokes ending at the perimeter.
      const [top, left, bottom, right, center] = projected;
      ctx.save();
      ctx.globalAlpha = gray * opacity;
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      for (const [x, y] of [left, bottom, right]) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = sheen;
      ctx.fill();
      for (const [x, y] of [top, left, bottom, right]) {
         ctx.moveTo(x, y);
         ctx.lineTo(center[0], center[1]);
      }
      ctx.lineJoin = "round";
      ctx.lineCap = "butt";
      ctx.strokeStyle = controlStroke;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();
   }
}

export function paintTextCursor(ctx: CanvasRenderingContext2D, radius: number, progress: number, color: string) {
   ctx.save();
   ctx.globalAlpha = progress;
   ctx.strokeStyle = color;
   ctx.lineWidth = radius * .11 - 1;
   ctx.beginPath();
   for (let i = 0; i < 4; i++) {
      ctx.moveTo(-radius * .44, -radius * .56);
      ctx.lineTo(0, -radius);
      ctx.lineTo(radius * .44, -radius * .56);
      ctx.rotate(Math.PI / 2);
   }
   ctx.stroke();
   const dot = radius * .085;
   ctx.fillStyle = color;
   ctx.beginPath();
   ctx.moveTo(0, -dot);
   ctx.lineTo(dot * .866, dot * .5);
   ctx.lineTo(-dot * .866, dot * .5);
   ctx.closePath();
   ctx.fill();
   ctx.restore();
}
