export function positionPointerGlow(element: HTMLElement, rect: DOMRect, clientX: number, clientY: number) {
   const x = clientX - rect.left;
   const y = clientY - rect.top;
   const angle = Math.atan2(y - rect.height / 2, x - rect.width / 2) * 180 / Math.PI + 90;

   element.style.setProperty("--pointer-glow-x", `${x}px`);
   element.style.setProperty("--pointer-glow-y", `${y}px`);
   element.style.setProperty("--pointer-glow-angle", `${angle}deg`);
}
