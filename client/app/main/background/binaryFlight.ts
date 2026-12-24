export function setFlightPath(element: HTMLElement, x: number, y: number) {
   // Bend the midpoint perpendicular to the line from the cursor to the target.
   for (const [name, bend] of [["main", .34], ["inner", .23], ["outer", .45]] as const) {
      const cx = x / 2 + y * bend;
      const cy = y / 2 - x * bend;
      element.style.setProperty(`--flight-${name}`, `path("M ${x} ${y} Q ${cx} ${cy} 0 0")`);
   }
}
