import { PrimaryBuilder, seededNoise } from "../primaryGeometry";

/** One merged vertex-colored mesh: no mesh or material per shingle or timber. */
export function buildCorralRoof(width: number, length: number) {
   const b = new PrimaryBuilder();
   const half = width / 2 + .23, end = length / 2 + .23;
   const rise = Math.min(1.75, Math.max(1.15, width * .23));
   const knee = half * .63, kneeY = rise * .70;
   const tones = ["#ae662b", "#bf7b36", "#ce8b40", "#9d5927", "#b77230", "#d3964b", "#a76531"];
   const frame = "#734322", edge = "#aa6a32";
   for (const side of [-1, 1]) {
      for (const [section, a, ay, c, cy] of [[0, 0, rise, knee, kneeY], [1, knee, kneeY, half, 0]] as const) {
         const pitch = Math.atan2(ay - cy, c - a), slope = Math.hypot(c - a, ay - cy);
         b.box(`underlay-${side}-${section}`, [slope + .035, .105, end * 2], [side * (a + c) / 2, (ay + cy) / 2, 0], frame, [0, 0, -side * pitch]);
         const rows = Math.max(2, Math.ceil(slope / .39)), row = slope / rows;
         const columns = Math.ceil(end * 2 / .48), step = end * 2 / columns;
         for (let r = 0; r < rows; r++) for (let column = -1; column < columns; column++) {
            const start = Math.max(-end, -end + (column + (r % 2) * .5) * step);
            const finish = Math.min(end, -end + (column + 1 + (r % 2) * .5) * step - .012);
            if (finish <= start) continue;
            const t = (r + .5) / rows, x = a + (c - a) * t, y = ay + (cy - ay) * t;
            const seed = (side + 2) * 10000 + section * 2300 + r * 97 + column;
            const color = tones[Math.floor(seededNoise(seed) * tones.length)];
            const lift = .078 + (rows - r) * .007;
            b.box(`shingle-${seed}`, [row + .035, .055, finish - start], [side * x, y + lift, (start + finish) / 2], color, [0, 0, -side * pitch]);
            // Sparse long grain accents follow the slope rather than scattered triangle noise.
            if (column % 2 === 0) b.box(`grain-${seed}`, [row * .72, .005, .009], [side * x, y + lift + .03, (start + finish) / 2 + .09], "#d69c57", [0, 0, -side * pitch]);
         }
         for (const z of [-end, end]) b.box(`rake-${side}-${section}-${z}`, [slope + .12, .15, .17], [side * (a + c) / 2, (ay + cy) / 2 + .08, z], edge, [0, 0, -side * pitch]);
      }
      b.box(`eave-${side}`, [.18, .5, end * 2 + .12], [side * (width / 2), -.15, 0], frame);
      b.box(`knee-cap-${side}`, [.16, .12, end * 2 + .08], [side * knee, kneeY + .11, 0], edge);
   }
   b.box("ridge", [.23, .17, end * 2 + .18], [0, rise + .11, 0], edge);
   for (const z of [-length / 2, length / 2]) {
      const outline: [number, number][] = [[-width / 2, -.4], [width / 2, -.4], [half, 0], [knee, kneeY], [0, rise], [-knee, kneeY], [-half, 0]];
      b.profile(`closed-gambrel-end-${z}`, outline, .12, [0, 0, z - .06], "#a66935");
      b.box(`gable-tie-${z}`, [width + .12, .16, .19], [0, .01, z], frame);
      b.box(`gable-king-post-${z}`, [.14, rise, .18], [0, rise / 2, z], frame);
      for (let x = -width / 2 + .35; x < width / 2; x += .4) {
         const ax = Math.abs(x), y = ax <= knee ? rise + (kneeY - rise) * ax / knee : kneeY * (half - ax) / (half - knee);
         b.box(`gable-seam-${z}-${x}`, [.014, Math.max(.05, y - .1), .008], [x, y / 2, z + (z < 0 ? -.065 : .065)], frame);
      }
   }
   const model = b.finish("corral-gambrel-roof", "User-selected painted wooden gambrel prototype, procedural shingles in varied timber tones");
   // PrimaryBuilder grounds standalone props; this roof instead uses its eave as its socket.
   model.geometry.translate(0, -.4, 0);
   model.geometry.computeBoundingBox(); model.geometry.computeBoundingSphere();
   return model;
}

/** Long staggered boards replace the corral straw surface with a continuous timber deck. */
export function buildCorralFloor(width: number, depth: number) {
   const b = new PrimaryBuilder();
   b.box("floor-dark-joints", [width, .008, depth], [0, .004, 0], "#382516");
   const rows = Math.max(1, Math.ceil(depth / .28)), rowWidth = depth / rows;
   for (let row = 0; row < rows; row++) {
      const z = -depth / 2 + (row + .5) * rowWidth;
      const length = 2.8, offset = row % 2 ? length / 2 : 0;
      for (let start = -width / 2 - offset, column = 0; start < width / 2; start += length, column++) {
         const left = Math.max(-width / 2, start), right = Math.min(width / 2, start + length);
         if (right - left < .02) continue;
         const color = ["#b76325", "#cb702a", "#bf6625", "#d47a30"][(row + column) % 4];
         b.box(`floor-board-${row}-${column}`, [right - left - .009, .024, rowWidth - .009], [(left + right) / 2, .02, z], color);
         for (const x of [left + .045, right - .045]) b.box(`floor-metal-nail-${row}-${column}-${x}`, [.012, .003, .012], [x, .033, z], "#494541");
         b.box(`floor-grain-${row}-${column}`, [(right - left) * .7, .001, .004], [(left + right) / 2, .0325, z + rowWidth * .22], "#a95822");
      }
   }
   return b.finish("corral-board-floor", "Long staggered timber floorboards with fine joints and recessed nail heads");
}
