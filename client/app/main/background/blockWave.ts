export function blockWave(element: HTMLElement) {
   const size = 22;
   const rows = Math.ceil(element.offsetHeight / size);
   const steps = Math.ceil(element.offsetWidth / size) + rows - 1;
   // Move a staircase one square per step, revealing each diagonal together.
   function edge(step: number) {
      const points = Array.from({ length: rows }, (_, row) => {
         const x = (step - row) * size;
         return `${x}px ${row * size}px, ${x}px ${(row + 1) * size}px`;
      });
      return `polygon(0 0, ${points.join(", ")}, 0 ${rows * size}px)`;
   }
   return { steps, edge };
}
