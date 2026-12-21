import { BufferGeometry, Float32BufferAttribute } from "three";

// The front apex projects to (16, 21.6) in the navigation mark.
export const vertices = [
   [0, 1, 0], [-1, 0, 0], [0, -1, 0], [1, 0, 0],
   [0, -.35, .78], [0, -.35, -.78],
] as const;
export const facets = [
   [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4],
   [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5],
] as const;
export const colors = ["#9adf55", "#04d57f", "#04aa91", "#04d57f"];

export function diamondGeometry() {
   const geometry = new BufferGeometry();
   geometry.setAttribute("position", new Float32BufferAttribute(vertices.flat(), 3));
   geometry.setIndex(facets.flat());
   facets.forEach((_, i) => geometry.addGroup(i * 3, 3, i % 4));
   geometry.computeVertexNormals();
   return geometry;
}
