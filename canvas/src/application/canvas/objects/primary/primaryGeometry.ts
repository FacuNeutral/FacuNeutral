import { BoxGeometry, BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Mesh, Shape, Vector3, type ColorRepresentation } from "three";
import { assembleEnvironmentModel, createEnvironmentModel, paintFacets, type EnvironmentModel } from "../../shared/environmentModel";

export type Point = [number, number, number];
export const STEEL_GRAY = "#a7b1b1";

/** Keep semantic component ranges even though rendering uses one merged, instanced mesh. */
export class PrimaryBuilder {
   private parts: BufferGeometry[] = [];
   private ranges: { name: string; start: number; count: number }[] = [];
   private vertexCount = 0;

   add(name: string, geometry: BufferGeometry, color: ColorRepresentation, variation = 0.05) {
      const part = paintFacets(geometry, color, variation);
      const pigment = new Color(color);
      const protectedPart = /brick|mortar|chimney|roof-tile|roof-underlay|plaster|pane|soil|straw|bedding|egg|flower|petal|leaf|metal|bolt|pin|hinge|strap|latch|ring|collar|glass|bulb|flame|visor|kernel/.test(name);
      const wood = !protectedPart && pigment.r > pigment.g * 1.15 && pigment.g > pigment.b * 1.3;
      part.setAttribute("woodMask", new Float32BufferAttribute(new Float32Array(part.getAttribute("position").count).fill(wood ? 1 : 0), 1));
      this.ranges.push({ name, start: this.vertexCount, count: part.getAttribute("position").count });
      this.vertexCount += part.getAttribute("position").count;
      this.parts.push(part);
   }

   box(name: string, size: Point, position: Point, color: ColorRepresentation, rotation: Point = [0, 0, 0]) {
      const geometry = new BoxGeometry(...size);
      geometry.rotateX(rotation[0]);
      geometry.rotateY(rotation[1]);
      geometry.rotateZ(rotation[2]);
      geometry.translate(...position);
      this.add(name, geometry, color);
   }

   profile(name: string, outline: [number, number][], depth: number, position: Point, color: ColorRepresentation) {
      const shape = new Shape();
      outline.forEach(([x, y], i) => i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y));
      shape.closePath();
      const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
      geometry.translate(...position);
      this.add(name, geometry, color);
   }

   finish(name: string, source: string): EnvironmentModel {
      const model = assembleEnvironmentModel(name, this.parts);
      model.material.userData.woodSurface = "vertex";
      model.source = source;
      model.geometry.userData = { parts: this.ranges, units: "meters", license: "Procedural geometry authored for this project; reference supplied by user" };
      return model;
   }
}

export const seededNoise = (seed: number) => {
   const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
   return value - Math.floor(value);
};

interface PartRange { name: string; start: number; count: number }
const partCache = new WeakMap<EnvironmentModel, { name: string; geometry: BufferGeometry; center: Vector3 }[]>();

/** Plain Three.js factories expose part selection and optional exploded inspection without
 * sacrificing the single shared geometry used by sandbox instancing. Resources remain cached. */
export function createPrimaryModel(model: EnvironmentModel) {
   const root = createEnvironmentModel(model);
   const body = root.children[0] as Mesh;
   const ranges = model.geometry.userData.parts as PartRange[];
   const modelCenter = model.geometry.boundingBox!.getCenter(new Vector3());
   const inspectionParts: Mesh[] = [];
   root.userData.units = "meters";
   root.userData.sculptRuntime = {
      groundSocket: [0, 0, 0],
      collider: model.geometry.boundingBox!.clone(),
      destructionGroups: ranges.map((part) => part.name),
      pickPart: (faceIndex: number) => ranges.find((part) => faceIndex * 3 >= part.start && faceIndex * 3 < part.start + part.count)?.name,
      setExploded: (amount = 0) => {
         if (!inspectionParts.length && amount > 0) {
            let parts = partCache.get(model);
            if (!parts) {
               parts = ranges.map((part) => {
                  const geometry = new BufferGeometry();
                  for (const key of ["position", "normal", "color"]) {
                     const attribute = model.geometry.getAttribute(key);
                     geometry.setAttribute(key, new Float32BufferAttribute(attribute.array.slice(part.start * 3, (part.start + part.count) * 3), 3));
                  }
                  geometry.computeBoundingBox();
                  const center = geometry.boundingBox!.getCenter(new Vector3());
                  geometry.translate(-center.x, -center.y, -center.z);
                  geometry.computeBoundingSphere();
                  return { name: part.name, geometry, center };
               });
               partCache.set(model, parts);
            }
            parts.forEach((part) => {
               const mesh = new Mesh(part.geometry, model.material);
               mesh.name = part.name;
               mesh.userData.partCenter = part.center;
               mesh.castShadow = mesh.receiveShadow = true;
               root.add(mesh); inspectionParts.push(mesh);
            });
         }
         body.visible = amount <= 0;
         inspectionParts.forEach((mesh) => {
            mesh.visible = amount > 0;
            const center = mesh.userData.partCenter as Vector3;
            mesh.position.copy(center).sub(modelCenter).multiplyScalar(1 + Math.max(0, amount)).add(modelCenter);
         });
      },
   };
   return root;
}
