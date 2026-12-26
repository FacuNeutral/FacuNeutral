import { useMemo } from "react";
import { Color, LatheGeometry, RingGeometry, type MeshStandardMaterial, Vector2 } from "three";
import { Surface } from "./Surface";

function buildFountain() {
   const stone = new Surface();
   function turn(tint: string, profile: [number, number][]) {
      const shape = new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 32);
      stone.add(shape, new Color(tint));
      shape.dispose();
   }
   turn("#535060", [[0,0],[.67,0],[.71,.08],[.71,.14],[.56,.18],[.47,.32],[0,.32]]);
   function bowl(y: number, r: number, hub: number) {
      turn("#787586", [[0,y-.35],[r*.44,y-.35],[r*.8,y-.24],[r*.97,y-.1],
         [r,y-.04],[r,y],[r-.07,y],[r-.1,y-.14],[0,y-.14]]);
      turn("#b6ac9e", [[r-.01,y-.07],[r+.018,y-.05],[r+.018,y],[r,y+.018],[r-.07,y+.018],[r-.07,y]]);

      // Keep the still water below the lip and tint a narrow sunlit path on the left.
      const pool = new RingGeometry(hub, r-.073, 48, 10);
      pool.rotateX(-Math.PI / 2).translate(0, y-.032, 0);
      const start = stone.positions.length;
      const blue = new Color("#65859c");
      const gold = new Color("#fff1b4");
      const tint = new Color();
      stone.add(pool, blue);
      pool.dispose();
      for (let i = start; i < stone.positions.length; i += 3) {
         const x = stone.positions[i] / r;
         const z = stone.positions[i+2] / r;
         const offset = x + .5 - .24*z + .04*Math.sin(23*z);
         const glint = Math.exp(-32*offset*offset) * (.36 + .16*Math.cos(26*z));
         tint.copy(blue).multiplyScalar(.88 + .14*z).lerp(gold, glint).toArray(stone.colors, i);
      }
   }
   bowl(.64,1,.29);
   turn("#645f70", [[0,.49],[.32,.49],[.29,.72],[.18,.78],[.13,1.06],[.17,1.23],[.25,1.29],[0,1.29]]);
   bowl(1.62,.55,.13);
   turn("#827d80", [[0,1.47],[.18,1.47],[.11,1.72],[.12,1.79],[.07,1.84],[0,1.84]]);
   return stone.finish();
}

export function StoneFountain({ material }: { material?: MeshStandardMaterial }) {
   const geometry = useMemo(() => buildFountain(), []);
   return <mesh geometry={geometry} material={material} renderOrder={-1}>
      {!material && <meshStandardMaterial vertexColors flatShading />}
   </mesh>;
}
