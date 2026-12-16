import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";

/** Closed, chamfered stone with broad irregular facets; deliberately no box-grid topology. */
export function createCliffRockGeometry(seed: number, shape: "rounded" | "slab" | "spire" | "wedge" | "cobble" = "rounded", mossy = false) {
   const positions: number[] = [], colors: number[] = [];
   const noise = (n: number) => { const s=Math.sin(seed*73.7+n*127.1)*43758.5453; return s-Math.floor(s); };
   const outline = shape === "cobble" ? Array.from({ length: 8 }, (_, i) => {
      const angle = i * Math.PI / 4;
      const radius = 0.46 + noise(i + 91) * 0.07;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
   }) : [[-0.32,-0.5],[0.3,-0.5],[0.5,-0.29],[0.5,0.28],[0.29,0.5],[-0.31,0.5],[-0.5,0.27],[-0.5,-0.3]];
   const levels = [-0.5,-0.31,0.28,0.5];
   const rings = levels.map((y,r) => outline.map(([x,z],i) => {
      const shrink=r===0 || r===3 ? 0.60+noise(r*10+i)*0.23 : 0.84+noise(i+15)*0.21;
      const point = new Vector3(x*shrink+(noise(i+31)-0.5)*0.09,y+(noise(r*8+i+71)-0.5)*0.085,z*shrink+(noise(i+47)-0.5)*0.09);
      return point;
   }));
   function face(a: Vector3,b: Vector3,c: Vector3,tint: number, depth = 0) {
      const normal=new Vector3().subVectors(b,a).cross(new Vector3().subVectors(c,a));
      const center=a.clone().add(b).add(c).multiplyScalar(1/3);
      if(normal.dot(center)<0) [b,c]=[c,b];
      const side = Math.abs(normal.y) / Math.max(normal.length(), 0.0001) < 0.85;
      if (mossy && side && depth === 0) {
         // More pigment samples on the same plane give growth a broken, organic edge.
         const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
         for (const [p, q, r] of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) face(p, q, r, tint, 1);
         return;
      }
      // Each stone has one mineral tone; its facets only vary gently in value.
      const base = new Color("#b2aaa0").lerp(new Color(noise(301) < 0.5 ? "#9fa3aa" : "#baa48d"), 0.35);
      base.multiplyScalar(0.95 + noise(tint + 211) * 0.10);
      for (const p of [a,b,c]) {
         // Growth hugs the lower sides, leaving the crown as exposed mineral.
         const stroke = Math.sin(p.x * 15 + p.y * 9 + p.z * 5 + seed) * 0.018;
         const top = Math.max(0, p.y + 0.12);
         const color = base.clone().lerp(new Color("#ddd0b8"), top * 0.22)
            .multiplyScalar(0.92 + p.y * 0.12 + stroke);
         const patch = Math.sin(p.x * 9 + seed) * 0.14 + Math.cos(p.z * 12 - seed) * 0.10
            + Math.sin(p.x * 23 + p.z * 17) * 0.04;
         const coverage = Math.max(0, Math.min(1, (Math.sin(p.x * 7 - p.z * 8 + seed) + 0.2) * 2));
         const moss = mossy && side ? Math.max(0, Math.min(1, (0.06 + patch - p.y) * 14)) * coverage : 0;
         const mossColor = new Color("#506a29").lerp(new Color("#8c9b3b"),
            Math.max(0, Math.min(1, (p.y + 0.5) * 0.65 + noise(tint + 401) * 0.25)));
         color.lerp(mossColor, moss * 0.96);
         positions.push(p.x,p.y,p.z); colors.push(color.r,color.g,color.b);
      }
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
   // Non-indexed triangles keep their own normals: each plane reads clearly in light.
   geometry.computeVertexNormals();
   geometry.computeBoundingBox(); geometry.computeBoundingSphere();
   return geometry;
}

function rockVariants(mossy: boolean) {
   return [
      ...[1,7,19,31].map(seed => createCliffRockGeometry(seed, "rounded", mossy && (seed === 7 || seed === 31))),
      createCliffRockGeometry(43, "slab"), createCliffRockGeometry(59, "spire", mossy), createCliffRockGeometry(71, "wedge"),
   ];
}

/** River banks, cliff masonry and paving stay free of growth. */
export const CLIFF_ROCK_GEOMETRIES = rockVariants(false);
export const PERIMETER_ROCK_GEOMETRIES = rockVariants(true);
