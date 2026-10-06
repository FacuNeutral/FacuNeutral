import { BufferGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { assembleEnvironmentModel, createEnvironmentModel, paintFacets } from "../../../shared/environmentModel";

const parts: BufferGeometry[] = [];

// Pointed, thick leaves form a compact radial bed underneath the two blooms.
for (let i = 0; i < 9; i++) {
   const angle = i * Math.PI * 2 / 9;
   const geometry = new IcosahedronGeometry(1, 0);
   geometry.scale(0.16, 0.12, 0.40);
   geometry.rotateX(-0.25 - (i % 3) * 0.15);
   geometry.translate(0, 0.17 + (i % 3) * 0.05, 0.30);
   geometry.rotateY(angle);
   parts.push(paintFacets(geometry, "#477527", 0.08, "#a4c934"));
}

function flower(position: Vector3, radius: number, count: number, color: string, tip: string, tilt: number) {
   const stem = new CylinderGeometry(0.024, 0.034, position.y, 5);
   stem.translate(position.x, position.y / 2, position.z);
   parts.push(paintFacets(stem, "#477127", 0.04));
   // Blooms face the isometric viewer, with a slight upward tilt; petals remain true volumes.
   const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 4)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -tilt));
   const transform = new Matrix4().compose(position, rotation, new Vector3(1, 1, 1));
   for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count + 0.08;
      // Broad beveled ends keep the petals distinct from pointed foliage.
      const outline = [[-0.11, 0.17], [-0.29, 0.55], [-0.26, 0.88], [-0.09, 1.05],
         [0.19, 1.01], [0.30, 0.79], [0.24, 0.49], [0.10, 0.17]];
      const points = outline.flatMap(([x, y]) => [
         new Vector3(x * radius, y * radius, -radius * 0.09),
         new Vector3(x * radius, y * radius, radius * 0.09),
      ]);
      points.push(new Vector3(0, radius * 0.65, radius * 0.21));
      const petal = new ConvexGeometry(points);
      petal.rotateZ(angle);
      petal.applyMatrix4(transform);
      parts.push(paintFacets(petal, color, 0.055, tip));
   }
   const center = new IcosahedronGeometry(radius * 0.31, 0);
   center.scale(1, 1, 0.65);
   center.translate(0, 0, radius * 0.13);
   center.applyMatrix4(transform);
   parts.push(paintFacets(center, "#e7a51a", 0.06, "#ffdc40"));
}

flower(new Vector3(-0.22, 0.83, -0.05), 0.42, 6, "#e5d5b7", "#fff3d7", 0.38);
flower(new Vector3(0.30, 0.52, 0.28), 0.29, 7, "#e78613", "#ffb923", 0.25);

export const FLOWERS_MODEL = assembleEnvironmentModel("flowers", parts);
export const createFlowersModel = () => createEnvironmentModel(FLOWERS_MODEL);
