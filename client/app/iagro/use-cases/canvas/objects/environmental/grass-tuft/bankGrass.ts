import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshStandardMaterial } from "three";
import { tintGrassDecoration } from "../../../state/terrainTextureTuning";

/** Bent ribbons with a lit ridge and darker roots, shared by river and perimeter clumps. */
export const bankGrassGeometry = new BufferGeometry();
const positions: number[] = [], colors: number[] = [];
for (let blade = 0; blade < 11; blade++) {
   const a = blade * 2.4, dx = Math.cos(a), dz = Math.sin(a);
   const h = 0.24 + blade % 4 * 0.055;
   const ring = (t: number, side: number) => {
      const width = 0.028 * (1 - t);
      return [dx * (0.025 + t * t * 0.23) - dz * width * side,
         h * (t - t * t * 0.12), dz * (0.025 + t * t * 0.23) + dx * width * side];
   };
   // One quad and a tapered tip replace three ribbon segments.
   for (const [t, side] of [[0, -1], [0, 1], [0.5, 1], [0, -1], [0.5, 1], [0.5, -1], [0.5, -1], [0.5, 1], [1, 0]]) {
      positions.push(...ring(t, side));
      const c = new Color("#3d642e").lerp(new Color(blade % 3 ? "#91ac42" : "#bdc66b"), t * 0.85);
      colors.push(c.r, c.g, c.b);
   }
}
bankGrassGeometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
bankGrassGeometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
bankGrassGeometry.computeVertexNormals();
export const bankGrassMaterial = tintGrassDecoration(new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide }), false, true);

/** Broader leaves for perimeter seams; river grass keeps its original thin silhouette. */
export const perimeterGrassGeometry = new BufferGeometry();
const perimeterPositions: number[] = [], perimeterColors: number[] = [];
for (let blade = 0; blade < 9; blade++) {
   const angle = blade * 2.4, dx = Math.cos(angle), dz = Math.sin(angle);
   const height = 0.28 + blade % 4 * 0.055;
   const point = (t: number, side: number) => {
      const width = Math.sin(t * Math.PI) * 0.062 + (1 - t) * 0.012;
      const lean = 0.02 + t * t * 0.22;
      return [dx * lean - dz * width * side, height * (t - t * t * 0.1), dz * lean + dx * width * side];
   };
   for (const [t, side] of [[0, -1], [0, 1], [0.5, 1], [0, -1], [0.5, 1], [0.5, -1], [0.5, -1], [0.5, 1], [1, 0]]) {
      perimeterPositions.push(...point(t, side));
      const color = new Color("#335625").lerp(new Color(blade % 3 ? "#84a636" : "#a6b94d"), t * 0.85);
      perimeterColors.push(color.r, color.g, color.b);
   }
}
perimeterGrassGeometry.setAttribute("position", new Float32BufferAttribute(perimeterPositions, 3));
perimeterGrassGeometry.setAttribute("color", new Float32BufferAttribute(perimeterColors, 3));
perimeterGrassGeometry.computeVertexNormals();
