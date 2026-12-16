import { useCallback, useLayoutEffect, useRef } from "react";

export function useSlidingAppControls(minimized: boolean, device: boolean) {
   const positions = useRef<Map<HTMLElement, DOMRect>>(null);
   const motions = useRef(new Map<HTMLElement, Animation>());
   const capture = useCallback((root: HTMLElement | null) => {
      const groups = root?.querySelectorAll<HTMLElement>("[data-app-control-group]");
      positions.current = new Map(Array.from(groups ?? [], group => [group, group.getBoundingClientRect()]));
   }, []);

   useLayoutEffect(() => {
      const before = positions.current;
      positions.current = null;
      if (!before) return;
      for (const [group, from] of before) {
         motions.current.get(group)?.cancel();
         if (!group.isConnected || !from.width || window.matchMedia("(prefers-reduced-motion: reduce)").matches) continue;
         const to = group.getBoundingClientRect();
         if (!to.width) continue;
         const scale = to.width / group.offsetWidth;
         const x = (from.left - to.left) / scale;
         const y = (from.top - to.top) / scale;
         if (Math.abs(x) < 1 && Math.abs(y) < 1) continue;

         const appControls = group.dataset.appControlGroup === "app";
         const passUnderDevice = device && appControls;
         const underX = (minimized ? x : 0) + group.offsetWidth + 16;
         const frames: Keyframe[] = [{ transform: `translate(${x}px, ${y}px)` }];
         if (passUnderDevice) {
            frames.push({
               offset: minimized ? .28 : .78,
               transform: `translate(${underX}px, ${minimized ? y * .78 : y * .22}px)`,
            });
         }
         frames.push({ transform: "translate(0, 0)" });
         if (passUnderDevice && !minimized) {
            frames[0].opacity = 0;
            frames[1].opacity = 1;
         }
         group.setAttribute("data-sliding-controls", "");
         const motion = group.animate(frames, {
            duration: passUnderDevice ? (minimized ? 840 : 420) : 360,
            delay: passUnderDevice && !minimized ? 720 : 0,
            easing: "cubic-bezier(.25, .7, .3, 1)",
            fill: "backwards",
         });
         motions.current.set(group, motion);
         const release = () => {
            if (motions.current.get(group) !== motion) return;
            group.removeAttribute("data-sliding-controls");
            motions.current.delete(group);
         };
         motion.onfinish = release;
         motion.oncancel = release;
      }
   }, [device, minimized]);

   useLayoutEffect(() => () => {
      motions.current.forEach(motion => motion.cancel());
   }, []);
   return capture;
}
