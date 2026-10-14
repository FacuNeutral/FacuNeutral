import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import { siloModelUrl } from "../../../assets/manifest";
import { SUPPLY_TEXTURED_METAL_MATERIAL } from "./supplyGeometry";

const prepared = new WeakMap<Object3D, { geometry: Mesh["geometry"]; material: MeshStandardMaterial }[]>();

/** Subtract the viewing aperture while interpolating the original atlas UVs and normals. */
function openVisor(source: BufferGeometry) {
   const geometry = source.index ? source.toNonIndexed() : source.clone();
   const attributes = Object.entries(geometry.attributes);
   const offsets = attributes.map(([, attribute], i) => attributes.slice(0, i).reduce((sum, [, previous]) => sum + previous.itemSize, 0));
   const stride = attributes.reduce((sum, [, attribute]) => sum + attribute.itemSize, 0);
   const positionOffset = offsets[attributes.findIndex(([name]) => name === "position")];
   const output: number[] = [];
   const emit = (polygon: number[][]) => {
      for (let i = 1; i + 1 < polygon.length; i++) output.push(...polygon[0], ...polygon[i], ...polygon[i + 1]);
   };
   // The timber and frame keep their old dimensions; only the front metal is opened.
   const planes = [[0, 1, 0.34], [0, -1, 0.34], [1, 1, -1.7], [1, -1, 3.26], [2, 1, -0.5]];
   const readVertex = (index: number) => attributes.flatMap(([, attribute]) =>
      Array.from({ length: attribute.itemSize }, (_, component) => attribute.getComponent(index, component)));
   for (let i = 0; i < geometry.getAttribute("position").count; i += 3) {
      let remaining = [readVertex(i), readVertex(i + 1), readVertex(i + 2)];
      for (const [axis, sign, offset] of planes) {
         const inside: number[][] = [], outside: number[][] = [];
         for (let j = 0; j < remaining.length; j++) {
            const a = remaining[j], b = remaining[(j + 1) % remaining.length];
            const da = a[positionOffset + axis] * sign + offset;
            const db = b[positionOffset + axis] * sign + offset;
            (da >= 0 ? inside : outside).push(a);
            if ((da >= 0) !== (db >= 0)) {
               const t = da / (da - db);
               const intersection = a.map((value, component) => value + (b[component] - value) * t);
               inside.push(intersection); outside.push(intersection);
            }
         }
         emit(outside);
         remaining = inside;
         if (remaining.length < 3) break;
      }
   }
   const result = new BufferGeometry();
   attributes.forEach(([name, attribute], index) => {
      const values: number[] = [];
      for (let i = offsets[index]; i < output.length; i += stride) values.push(...output.slice(i, i + attribute.itemSize));
      result.setAttribute(name, new Float32BufferAttribute(values, attribute.itemSize));
   });
   result.normalizeNormals();
   result.computeBoundingBox(); result.computeBoundingSphere();
   geometry.dispose();
   return result;
}

/** Keep the embedded UVs and PBR maps, seating the imported reservoir on the existing timber. */
export default function SiloReservoir() {
   const { scene } = useGLTF(siloModelUrl);
   const parts = useMemo(() => {
      const cached = prepared.get(scene);
      if (cached) return cached;
      scene.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(scene);
      const center = bounds.getCenter(new Vector3());
      const scale = 2.4 / (bounds.max.y - bounds.min.y);
      const models: { geometry: Mesh["geometry"]; material: MeshStandardMaterial }[] = [];
      scene.traverse((node) => {
         if (!(node instanceof Mesh)) return;
         const geometry = node.geometry.clone();
         geometry.applyMatrix4(node.matrixWorld);
         geometry.translate(-center.x, -bounds.min.y, -center.z);
         geometry.scale(scale, scale, scale);
         // The GLB's existing opening faces +X; the animated visor faces +Z.
         geometry.rotateY(-Math.PI / 2);
         geometry.translate(0, 1.6, 0);
         const source = node.material as MeshStandardMaterial;
         const material = source.clone();
         material.envMap = SUPPLY_TEXTURED_METAL_MATERIAL.envMap;
         material.envMapIntensity = 0.8;
         material.metalness = 0.8;
         material.roughness = 0.42;
         // Interior faces remain visible through the visor instead of exposing the sky.
         material.side = DoubleSide;
         material.userData.textureGroup = "supply-metal";
         models.push({ geometry: openVisor(geometry), material });
         geometry.dispose();
      });
      prepared.set(scene, models);
      return models;
   }, [scene]);
   return <group name="imported-silo" dispose={null}>{parts.map(({ geometry, material }, index) => (
      <instancedMesh key={index} name={`silo-shell-${index}`} args={[geometry, material, 1]} castShadow receiveShadow dispose={null} />
   ))}</group>;
}

useGLTF.preload(siloModelUrl);
