import { BufferGeometry, Color, Float32BufferAttribute, Object3D, Vector3 } from "three";

// Batch the static triangles into one draw per landscape feature.
export class Surface {
   positions: number[] = [];
   colors: number[] = [];
   transform = new Object3D();
   point = new Vector3();

   add(shape: BufferGeometry, color: Color) {
      const { position } = shape.attributes;
      this.transform.updateMatrix();
      for (let i = 0; i < (shape.index?.count ?? position.count); i++) {
         const p = this.point.fromBufferAttribute(position, shape.index?.getX(i) ?? i).applyMatrix4(this.transform.matrix);
         this.positions.push(p.x, p.y, p.z);
         this.colors.push(color.r, color.g, color.b);
      }
   }

   finish() {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
      geometry.computeVertexNormals();
      return geometry;
   }
}
