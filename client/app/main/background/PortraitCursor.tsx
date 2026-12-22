import { createPortal } from "react-dom";
import { type RefObject, useEffect, useRef } from "react";
import { paintLogo } from "./portraitLogo";

export default function PortraitCursor({ scroll }: { scroll: RefObject<HTMLDivElement | null> }) {
   const diamond = useRef<HTMLCanvasElement>(null);
   useEffect(() => {
      const portrait = scroll.current!.querySelector<HTMLElement>(".bg-portrait")!;
      const sidebar = document.querySelector<SVGSVGElement>(".canvas-project-parent .canvas-portfolio-icon");
      const menu = document.querySelector<HTMLElement>(".canvas-site-brand .canvas-signature-logo");
      const logo = diamond.current!;
      const faces = logo.getContext("2d")!;
      let lastSize = 0;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)");
      let frame = 0, last = 0, progress = 0, px = 0, py = 0;
      function paint(now: number) {
         frame = requestAnimationFrame(paint);
         const dt = Math.min(50, now - last);
         last = now;
         const icon = sidebar?.getBoundingClientRect();
         const home = icon?.width && icon.right > 0 ? icon : menu?.getBoundingClientRect();
         if (!home) return;
         const time = reduced.matches ? 0 : now;
         const radius = Number(portrait.style.getPropertyValue("--diamond-radius"));
         const desired = radius ? 1 : 0;
         progress += Math.sign(desired - progress) * Math.min(Math.abs(desired - progress), reduced.matches ? 1 : dt / 185);
         const away = progress > 0;
         if (sidebar && sidebar.hasAttribute("data-away") !== away) sidebar.toggleAttribute("data-away", away);
         logo.hidden = !away;
         if (!away) return;
         const rect = portrait.getBoundingClientRect();
         const center = portrait.style.getPropertyValue("--lens-center").split(" ").map(parseFloat);
         if (Number.isFinite(center[0])) {
            px = rect.left + center[0];
            py = rect.top + center[1];
         }
         const x = home.left + home.width / 2, y = home.top + home.height / 2;
         const logoX = x + (px - x) * progress;
         const logoY = y + (py - y) * progress;
         // Cross the sidebar boundary without clipping the moving diamond to the stage.
         const size = Math.ceil(Math.max(radius || 47, home.width / 2) * 2 + 8);
         const ratio = Math.min(2, devicePixelRatio);
         if (lastSize !== size) {
            lastSize = size;
            logo.width = logo.height = Math.ceil(size * ratio);
            logo.style.width = logo.style.height = size + "px";
         }
         logo.style.transform = `translate3d(${logoX - size / 2}px, ${logoY - size / 2}px, 0)`;
         faces.resetTransform();
         faces.clearRect(0, 0, logo.width, logo.height);
         faces.save();
         faces.translate(logo.width / 2, logo.height / 2);
         faces.scale(ratio, ratio);
         const turn = Number(portrait.style.getPropertyValue("--diamond-turn"));
         if (turn && !reduced.matches) faces.rotate(turn * Math.PI / 180);
         paintLogo(faces, time, progress, home.width * .5 * (1 - progress) + (radius || 47) * progress,
            portrait.dataset.wireframe);
         faces.restore();
      }
      frame = requestAnimationFrame(paint);
      return () => {
         cancelAnimationFrame(frame);
         sidebar?.removeAttribute("data-away");
      };
   }, [scroll]);

   return createPortal(<canvas ref={diamond} className="bg-moving-logo" aria-hidden="true" hidden />, document.body);
}
