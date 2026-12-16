import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, type ColorRepresentation } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface EnvironmentModelProps {
   id?: string;
   position?: [number, number, number];
   rotationY?: number;
   scale?: number;
   spanScale?: number;
   onSelect?: (id: string) => void;
}

export interface EnvironmentPlacement extends EnvironmentModelProps { id: string }

export interface EnvironmentModel {
   name: string;
   geometry: BufferGeometry;
   material: MeshStandardMaterial;
   source: string;
}

/** Convert a part to flat triangles with a constant color on each face. Owns its input. */
export function paintFacets(input: BufferGeometry, base: ColorRepresentation, variation = 0.08, top?: ColorRepresentation): BufferGeometry {
   const geometry = input.index ? input.toNonIndexed() : input;
   if (geometry !== input) input.dispose();
   geometry.deleteAttribute("uv");
   geometry.computeVertexNormals();
   geometry.computeBoundingBox();
   const positions = geometry.getAttribute("position");
   const normals = geometry.getAttribute("normal");
   const low = new Color(base);
   const high = new Color(top ?? base);
   const bounds = geometry.boundingBox!;
   const height = Math.max(0.01, bounds.max.y - bounds.min.y);
   const colors: number[] = [];
   for (let i = 0; i < positions.count; i += 3) {
      const y = (positions.getY(i) + positions.getY(i + 1) + positions.getY(i + 2)) / 3;
      const tone = Math.max(0, Math.min(1, (y - bounds.min.y) / height));
      const color = low.clone().lerp(high, tone * 0.8 + Math.max(0, normals.getY(i)) * 0.2);
      color.multiplyScalar(1 + Math.sin(i * 5.73 + 0.8) * variation);
      for (let corner = 0; corner < 3; corner++) colors.push(color.r, color.g, color.b);
   }
   geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
   return geometry;
}

/** One immutable geometry/material pair per model, reused by factories and instances. */
export function assembleEnvironmentModel(name: string, parts: BufferGeometry[]): EnvironmentModel {
   const geometry = mergeGeometries(parts)!;
   parts.forEach((part) => part.dispose());
   geometry.computeBoundingBox();
   geometry.translate(0, -geometry.boundingBox!.min.y, 0);
   geometry.computeBoundingBox();
   geometry.computeBoundingSphere();
   geometry.name = `${name}-low-poly`;
   return { name, geometry, material: new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }),
      source: "assets/reference-render/objetcs/templetes/01-environment-elements.png" };
}

/** The ground-level root can be positioned freely in a plain Three.js scene. */
export function createEnvironmentModel(model: EnvironmentModel): Group {
   const root = new Group();
   root.name = model.name;
   root.userData = { source: model.source, units: "canvas-world-units", procedural: true };
   const mesh = new Mesh(model.geometry, model.material);
   mesh.name = `${model.name}-body`;
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   root.add(mesh);
   return root;
}
