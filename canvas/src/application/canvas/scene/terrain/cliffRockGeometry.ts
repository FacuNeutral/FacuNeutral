import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";

/** Closed, chamfered stone with broad irregular facets; deliberately no box-grid topology. */
export function createCliffRockGeometry(seed: number, shape: "rounded" | "slab" | "spire" | "wedge" = "rounded") {
   const positions: number[] = [], colors: number[] = [];
   const noise = (n: number) => { const s=Math.sin(seed*73.7+n*127.1)*43758.5453; return s-Math.floor(s); };
   const outline = [[-0.32,-0.5],[0.3,-0.5],[0.5,-0.29],[0.5,0.28],[0.29,0.5],[-0.31,0.5],[-0.5,0.27],[-0.5,-0.3]];
   const levels = [-0.5,-0.31,0.28,0.5];
   const rings = levels.map((y,r) => outline.map(([x,z],i) => {
      const shrink=r===0 || r===3 ? 0.76+noise(r*10+i)*0.12 : 0.97;
      const point = new Vector3(x*shrink+(noise(i+31)-0.5)*0.09,y+(noise(r*8+i+71)-0.5)*0.085,z*shrink+(noise(i+47)-0.5)*0.09);
      return point;
   }));
   function face(a: Vector3,b: Vector3,c: Vector3,tint: number) {
      const normal=new Vector3().subVectors(b,a).cross(new Vector3().subVectors(c,a));
      const center=a.clone().add(b).add(c).multiplyScalar(1/3);
      if(normal.dot(center)<0) [b,c]=[c,b];
      const color=new Color(seed===7 || seed===31 ? "#aeb6bf" : "#d3caba").multiplyScalar(0.72+noise(tint)*0.40);
      for(const p of [a,b,c]) { positions.push(p.x,p.y,p.z); colors.push(color.r,color.g,color.b); }
   }
   for(let r=0;r<3;r++) for(let i=0;i<8;i++) {
      const j=(i+1)%8, a=rings[r][i],b=rings[r][j],c=rings[r+1][j],d=rings[r+1][i];
      const center=a.clone().add(b).add(c).add(d).multiplyScalar(0.25);
      // A shallow ridge splits the large face into readable planes.
      const outward=new Vector3(center.x,0,center.z).normalize();
      center.addScaledVector(outward,0.025+noise(r*8+i+107)*0.035);
      for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]]) face(p,q,center,r*8+i+3);
   }
   for(const r of [0,3]) {
      const center=new Vector3(0,r===0?-0.48:0.49,0);
      for(let i=0;i<8;i++) face(rings[r][i],rings[r][(i+1)%8],center,r*9+i+27);
   }
   const geometry=new BufferGeometry();
   geometry.setAttribute("position",new Float32BufferAttribute(positions,3));
   geometry.setAttribute("color",new Float32BufferAttribute(colors,3));
   // Three additional silhouettes: broad flat slab, narrow tall rock, slanted wedge.
   const vertices = geometry.getAttribute("position");
   for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
      if (shape === "slab") vertices.setXYZ(i, x * 1.22, y * 0.53, z * 1.12);
      if (shape === "spire") vertices.setXYZ(i, x * (0.72 - y * 0.28) + y * 0.18, y * 1.27, z * 0.78);
      if (shape === "wedge") vertices.setXYZ(i, x * 1.04 + y * 0.35, y * (0.8 + x * 0.48), z * 0.93);
   }
   geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
   return geometry;
}

export const CLIFF_ROCK_GEOMETRIES = [
   ...[1,7,19,31].map(seed => createCliffRockGeometry(seed)),
   createCliffRockGeometry(43, "slab"), createCliffRockGeometry(59, "spire"), createCliffRockGeometry(71, "wedge"),
];
