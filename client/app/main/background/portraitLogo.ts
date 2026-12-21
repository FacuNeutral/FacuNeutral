import { colors, facets, vertices } from "./diamond";

type Point = [number, number];

// Project the lab mesh into the same canvas as the three streams.
function paintLogo(ctx: CanvasRenderingContext2D, time: number, absorption: number, radius: number) {
   const yaw = .48 * Math.sin(time * .0012) * (1 - absorption);
   const pitch = .16 * Math.cos(time * .0012) * (1 - absorption);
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
      ctx.fillStyle = colors[index % 4];
      ctx.fill();
      ctx.strokeStyle = "#ceffe940";
      ctx.stroke();
   }
}

export function startLogo(canvas: HTMLCanvasElement, portrait: HTMLElement, reduced: MediaQueryList,
   getTargets: () => Point[]) {
   const stage = portrait.closest(".bg-stage")!;
   const ctx = canvas.getContext("2d")!;
   let absorbed = false, progress = 0, frame = 0, last = 0;
   let destination: Point = [0, 0];
   let endRadius = 0;
   function resize() {
      const ratio = Math.min(1.5, devicePixelRatio);
      canvas.width = Math.round(innerWidth * ratio);
      canvas.height = Math.round(innerHeight * ratio);
      canvas.style.width = innerWidth + "px";
      canvas.style.height = innerHeight + "px";
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      schedule();
   }
   function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
   }
   function paint(time: number) {
      frame = 0;
      const delta = Math.min(50, time - last);
      last = time;
      progress = reduced.matches ? Number(absorbed) : Math.max(0, Math.min(1, progress + delta / (absorbed ? 210 : -260)));
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      if (progress === 1) return;
      const t = progress * progress * (3 - 2 * progress);
      const rect = portrait.getBoundingClientRect();
      const anchor = stage.querySelector(".bg-logo-anchor")?.getBoundingClientRect();
      const radius = anchor ? anchor.width / 2 : Math.min(34, innerWidth * .05);
      const x = anchor ? anchor.left + radius : innerWidth * .22;
      const y = anchor ? anchor.top + radius : rect.top + rect.height * .61;
      const now = reduced.matches ? 0 : time;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "600 11px monospace";
      getTargets().forEach(([tx, ty], lane) => {
         const dx = rect.left + tx * rect.width - x;
         const dy = rect.top + ty * rect.height - y;
         const count = Math.max(5, Math.round(Math.hypot(dx, dy) / 24));
         for (let i = 0; i < count; i++) {
            const u = (i / count + now / (4600 + lane * 350) + lane * .23) % 1;
            const bend = Math.sin(u * Math.PI) * (lane - 1) * 44;
            ctx.globalAlpha = (1 - t) * Math.sin(u * Math.PI) ** .55 * .78;
            ctx.fillStyle = colors[(i + lane) % 4];
            ctx.fillText(String((i + lane) % 2), x + dx * u, y + dy * u + bend);
         }
      });
      ctx.save();
      ctx.translate(x + (destination[0] - x) * t, y + (destination[1] - y) * t);
      ctx.globalAlpha = .82 * (1 - t);
      paintLogo(ctx, now, t, radius + (endRadius - radius) * t);
      ctx.restore();
      if (!reduced.matches) schedule();
   }
   resize();
   window.addEventListener("resize", resize);
   return {
      set(active: boolean, x: number, y: number, radius: number) {
         if (active) {
            destination = [x, y];
            endRadius = radius;
         }
         if (active === absorbed) return;
         absorbed = active;
         last = performance.now();
         schedule();
      },
      dispose() {
         cancelAnimationFrame(frame);
         window.removeEventListener("resize", resize);
      },
   };
}
