import { BoxGeometry, BufferGeometry, ExtrudeGeometry, IcosahedronGeometry, Shape, Vector3, type ColorRepresentation } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { PrimaryBuilder, type Point } from "../primaryGeometry";
import type { EnvironmentModel } from "../../../shared/environmentModel";

// Rich terracotta tones matching the reference illustration
const BRICK_COLORS = [
   "#c85327",
   "#d75f30",
   "#be4921",
   "#da6733",
   "#b4411b",
   "#e16f39",
   "#c54e25",
   "#cf592b",
   "#ea7b42",
] as const;

// Pale sandy limestone mortar
const MORTAR_COLORS = [
   "#ded4c3",
   "#d5c9b6",
   "#c8bbaa",
   "#baa996",
] as const;

/** Creates a beveled low-poly box where all edges and corners have clean 45-degree chamfers. */
function createBeveledBox(w: number, h: number, d: number, bevel = 0.012): BufferGeometry {
   const b = Math.min(bevel, w * 0.15, h * 0.15, d * 0.15);
   const s = new Shape();
   s.moveTo(-w / 2 + b, -h / 2);
   s.lineTo(w / 2 - b, -h / 2);
   s.lineTo(w / 2, -h / 2 + b);
   s.lineTo(w / 2, h / 2 - b);
   s.lineTo(w / 2 - b, h / 2);
   s.lineTo(-w / 2 + b, h / 2);
   s.lineTo(-w / 2, h / 2 - b);
   s.lineTo(-w / 2, -h / 2 + b);
   s.closePath();

   const g = new ExtrudeGeometry(s, {
      depth: Math.max(0.01, d - 2 * b),
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 1,
      steps: 1,
      curveSegments: 1,
   });
   g.translate(0, 0, -d / 2 + b);
   return g;
}

/** Creates a fractured masonry brick: beveled on intact faces, with a rough, jagged break on one end. */
function createFracturedBrick(
   w: number,
   h: number,
   d: number,
   breakSide: "left" | "right",
   seed = 0
): BufferGeometry {
   const hw = w / 2;
   const hh = h / 2;
   const hd = d / 2;
   const b = 0.012;

   const intactSign = breakSide === "left" ? 1 : -1;
   const breakSign = -intactSign;

   const pseudo = (n: number) => {
      const v = Math.sin(seed * 41.73 + n * 23.51) * 43758.5453;
      return v - Math.floor(v);
   };

   const pts: Vector3[] = [];

   // Intact end: 12 beveled corner vertices
   for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
         pts.push(new Vector3(intactSign * hw, sy * (hh - b), sz * (hd - b)));
         pts.push(new Vector3(intactSign * (hw - b), sy * hh, sz * (hd - b)));
         pts.push(new Vector3(intactSign * (hw - b), sy * (hh - b), sz * hd));
      }
   }

   // Mid-span perimeter vertices
   for (const sy of [-hh, hh]) {
      for (const sz of [-hd, hd]) {
         pts.push(new Vector3(intactSign * hw * 0.3, sy, sz));
         pts.push(new Vector3(-intactSign * hw * 0.2, sy, sz));
      }
   }

   // Broken fracture face: realistic jagged break profile
   const breakEdgeX = breakSign * hw;
   const topChip = 0.04 + pseudo(1) * 0.03;
   const botChip = 0.02 + pseudo(2) * 0.02;

   pts.push(new Vector3(breakEdgeX - breakSign * topChip, hh, -hd + b));
   pts.push(new Vector3(breakEdgeX - breakSign * (topChip + 0.03), hh, hd - b));
   pts.push(new Vector3(breakEdgeX - breakSign * 0.02, 0, -hd));
   pts.push(new Vector3(breakEdgeX - breakSign * 0.03, 0, hd));
   pts.push(new Vector3(breakEdgeX - breakSign * botChip, -hh, -hd + b));
   pts.push(new Vector3(breakEdgeX - breakSign * (botChip + 0.02), -hh, hd - b));
   pts.push(new Vector3(breakEdgeX - breakSign * 0.02, hh * 0.3, 0));
   pts.push(new Vector3(breakEdgeX - breakSign * 0.05, -hh * 0.3, 0));

   try {
      const geom = new ConvexGeometry(pts);
      geom.computeVertexNormals();
      return geom;
   } catch {
      return createBeveledBox(w, h, d, b);
   }
}

/** Creates an organic crumbly mortar crust covering the top of a broken step. */
function createCrumblyMortar(w: number, d: number, h: number, seed = 0): BufferGeometry {
   const hw = w / 2;
   const hd = d / 2;
   const hh = h / 2;

   const pseudo = (n: number) => {
      const v = Math.sin(seed * 53.11 + n * 19.37) * 43758.5453;
      return v - Math.floor(v);
   };

   const pts: Vector3[] = [];

   // Bottom vertices (flat to sit cleanly on brick)
   for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
         pts.push(new Vector3(sx * (hw - 0.005), -hh, sz * (hd - 0.005)));
      }
   }
   pts.push(new Vector3(0, -hh, 0));

   // Top perimeter vertices with organic height variations and jagged overhangs
   const perimeter = [
      [-hw, -hd, -0.008 + pseudo(1) * 0.016],
      [-hw * 0.4, -hd, 0.008 + pseudo(2) * 0.016],
      [hw * 0.3, -hd, -0.005 + pseudo(3) * 0.016],
      [hw, -hd, 0.005 + pseudo(4) * 0.016],
      [hw, 0, 0.010 + pseudo(5) * 0.016],
      [hw, hd, -0.008 + pseudo(6) * 0.016],
      [hw * 0.2, hd, 0.012 + pseudo(7) * 0.016],
      [-hw * 0.5, hd, -0.006 + pseudo(8) * 0.016],
      [-hw, hd, 0.007 + pseudo(9) * 0.016],
      [-hw, 0, -0.005 + pseudo(10) * 0.016],
      // Interior bumps
      [-hw * 0.3, 0, 0.015 + pseudo(11) * 0.016],
      [hw * 0.2, 0, 0.012 + pseudo(12) * 0.016],
   ];

   for (const [x, z, dy] of perimeter) {
      pts.push(new Vector3(x, hh + dy, z));
   }

   try {
      const geom = new ConvexGeometry(pts);
      geom.computeVertexNormals();
      return geom;
   } catch {
      return createBeveledBox(w, h, d, 0.005);
   }
}

/** Low-poly faceted rubble or mortar chunk. */
function createRubbleChunk(radius: number, scaleY = 0.65, scaleZ = 0.85): BufferGeometry {
   const g = new IcosahedronGeometry(radius, 0);
   g.scale(1, scaleY, scaleZ);
   g.computeVertexNormals();
   return g;
}

export function buildBrickWallBroken(): EnvironmentModel {
   const b = new PrimaryBuilder();

   const brickH = 0.155;
   const bedH = 0.022;
   const courseStep = brickH + bedH;
   const wallD = 0.28;

   let partIdx = 0;
   const addPart = (name: string, geom: BufferGeometry, color: ColorRepresentation, variation = 0.05) => {
      b.add(`${name}-${partIdx++}`, geom, color, variation);
   };

   const addBeveledBrick = (
      name: string,
      w: number,
      pos: Point,
      rot: Point = [0, 0, 0],
      colorIdx = 0,
      d = wallD,
      h = brickH
   ) => {
      const g = createBeveledBox(w, h, d);
      if (rot[2] !== 0) g.rotateZ(rot[2]);
      if (rot[0] !== 0) g.rotateX(rot[0]);
      if (rot[1] !== 0) g.rotateY(rot[1]);
      g.translate(...pos);
      addPart(name, g, BRICK_COLORS[colorIdx % BRICK_COLORS.length], 0.06);
   };

   const addBrokenBrick = (
      name: string,
      w: number,
      pos: Point,
      breakSide: "left" | "right",
      rot: Point = [0, 0, 0],
      colorIdx = 0,
      d = wallD,
      h = brickH
   ) => {
      const g = createFracturedBrick(w, h, d, breakSide, partIdx);
      if (rot[2] !== 0) g.rotateZ(rot[2]);
      if (rot[0] !== 0) g.rotateX(rot[0]);
      if (rot[1] !== 0) g.rotateY(rot[1]);
      g.translate(...pos);
      addPart(name, g, BRICK_COLORS[colorIdx % BRICK_COLORS.length], 0.07);
   };

   const addMortarLayer = (
      name: string,
      w: number,
      pos: Point,
      d = wallD * 0.94,
      h = bedH,
      colorIdx = 0
   ) => {
      const g = createBeveledBox(w, h, d, 0.005);
      g.translate(...pos);
      addPart(name, g, MORTAR_COLORS[colorIdx % MORTAR_COLORS.length], 0.04);
   };

   const addCrumblyMortarCrust = (
      name: string,
      w: number,
      pos: Point,
      d = wallD * 0.92,
      h = 0.024
   ) => {
      const g = createCrumblyMortar(w, d, h, partIdx);
      g.translate(...pos);
      addPart(name, g, MORTAR_COLORS[0], 0.06);
   };

   // -------------------------------------------------------------------------
   // 1. BASE LEVEL & FOUNDATION (Course 0: y ~ 0.085)
   // -------------------------------------------------------------------------
   const y0 = brickH / 2 + 0.008;

   // Ground bedding mortar layer
   addMortarLayer("base-bed-mortar", 3.08, [0, 0.006, 0], wallD * 1.02, 0.014, 0);

   // Course 0 bricks running across the entire base
   const c0 = [
      { x: -1.28, w: 0.48, c: 0 },
      { x: -0.79, w: 0.48, c: 1 },
      { x: -0.30, w: 0.48, c: 2 },
      { x: 0.19, w: 0.48, c: 3 },
      { x: 0.68, w: 0.48, c: 4 },
      { x: 1.17, w: 0.48, c: 5 },
      { x: 1.47, w: 0.10, c: 6 },
      { x: -1.53, w: 0.04, c: 7 },
   ];
   for (const [i, brick] of c0.entries()) {
      addBeveledBrick(`brick-c0-${i}`, brick.w, [brick.x, y0, 0], [0, 0, 0], brick.c);
   }

   // Vertical mortar joints between Course 0 bricks
   for (const jx of [-1.035, -0.545, -0.055, 0.435, 0.925]) {
      addMortarLayer(`joint-c0-${jx}`, 0.018, [jx, y0, 0], wallD * 0.92, brickH * 0.92, 1);
   }

   // Bed mortar between Course 0 and 1
   addMortarLayer("mortar-c0-left", 1.45, [-0.78, y0 + brickH / 2 + bedH / 2, 0], wallD * 0.96, bedH, 1);
   addMortarLayer("mortar-c0-right", 1.35, [0.82, y0 + brickH / 2 + bedH / 2, 0], wallD * 0.96, bedH, 2);
   addCrumblyMortarCrust("mortar-c0-breach", 0.28, [0.08, y0 + brickH / 2 + bedH / 2, 0], wallD * 0.94, bedH);

   // -------------------------------------------------------------------------
   // 2. COURSE 1 (y ~ 0.265)
   // -------------------------------------------------------------------------
   const y1 = y0 + courseStep;

   // Left standing part
   addBeveledBrick("brick-c1-left-end", 0.24, [-1.40, y1, 0], [0, 0, 0], 3);
   addBeveledBrick("brick-c1-left-1", 0.48, [-1.03, y1, 0], [0, 0, 0], 4);
   addBeveledBrick("brick-c1-left-2", 0.48, [-0.54, y1, 0], [0, 0, 0], 5);
   addBrokenBrick("brick-c1-left-break", 0.36, [-0.11, y1, 0], "right", [0, 0, 0], 6);

   for (const jx of [-1.275, -0.785, -0.295]) {
      addMortarLayer(`joint-c1-left-${jx}`, 0.018, [jx, y1, 0], wallD * 0.92, brickH * 0.92, 2);
   }

   // Center low broken brick inside breach
   addBrokenBrick("brick-c1-breach-chunk", 0.24, [0.15, y1 - 0.01, 0.01], "right", [0.03, 0.06, -0.03], 7, wallD * 0.96);

   // Right standing part
   addBrokenBrick("brick-c1-right-break", 0.32, [0.42, y1, 0], "left", [0, 0, 0], 8);
   addBeveledBrick("brick-c1-right-1", 0.48, [0.83, y1, 0], [0, 0, 0], 0);
   addBeveledBrick("brick-c1-right-2", 0.46, [1.31, y1, 0], [0, 0, 0], 1);

   for (const jx of [0.585, 1.075]) {
      addMortarLayer(`joint-c1-right-${jx}`, 0.018, [jx, y1, 0], wallD * 0.92, brickH * 0.92, 1);
   }

   // Bed mortar between Course 1 and 2
   addMortarLayer("mortar-c1-left", 1.20, [-0.88, y1 + brickH / 2 + bedH / 2, 0], wallD * 0.95, bedH, 0);
   addMortarLayer("mortar-c1-right", 1.10, [0.94, y1 + brickH / 2 + bedH / 2, 0], wallD * 0.95, bedH, 1);
   addCrumblyMortarCrust("mortar-c1-breach", 0.22, [-0.05, y1 + brickH / 2 + bedH / 2, 0], wallD * 0.92, bedH);

   // -------------------------------------------------------------------------
   // 3. COURSE 2 (y ~ 0.442)
   // -------------------------------------------------------------------------
   const y2 = y1 + courseStep;

   // Left standing section
   addBeveledBrick("brick-c2-left-0", 0.48, [-1.28, y2, 0], [0, 0, 0], 2);
   addBeveledBrick("brick-c2-left-1", 0.48, [-0.79, y2, 0], [0, 0, 0], 3);
   addBrokenBrick("brick-c2-left-break", 0.36, [-0.36, y2, 0], "right", [0, 0, -0.02], 4);

   for (const jx of [-1.035, -0.545]) {
      addMortarLayer(`joint-c2-left-${jx}`, 0.018, [jx, y2, 0], wallD * 0.92, brickH * 0.92, 3);
   }

   // Right standing section
   addBrokenBrick("brick-c2-right-break", 0.34, [0.52, y2, 0], "left", [0, 0, 0.02], 5);
   addBeveledBrick("brick-c2-right-1", 0.48, [0.94, y2, 0], [0, 0, 0], 6);
   addBeveledBrick("brick-c2-right-end", 0.24, [1.31, y2, 0], [0, 0, 0], 7);

   for (const jx of [0.695, 1.185]) {
      addMortarLayer(`joint-c2-right-${jx}`, 0.018, [jx, y2, 0], wallD * 0.92, brickH * 0.92, 0);
   }

   // Bed mortar between Course 2 and 3
   addMortarLayer("mortar-c2-left", 0.98, [-0.98, y2 + brickH / 2 + bedH / 2, 0], wallD * 0.95, bedH, 2);
   addMortarLayer("mortar-c2-right", 0.92, [1.02, y2 + brickH / 2 + bedH / 2, 0], wallD * 0.95, bedH, 3);
   addCrumblyMortarCrust("mortar-c2-step-l", 0.20, [-0.26, y2 + brickH / 2 + bedH / 2, 0], wallD * 0.90, bedH);
   addCrumblyMortarCrust("mortar-c2-step-r", 0.20, [0.44, y2 + brickH / 2 + bedH / 2, 0], wallD * 0.90, bedH);

   // -------------------------------------------------------------------------
   // 4. COURSE 3 (y ~ 0.619)
   // -------------------------------------------------------------------------
   const y3 = y2 + courseStep;

   // Left standing section
   addBeveledBrick("brick-c3-left-end", 0.24, [-1.40, y3, 0], [0, 0, 0], 0);
   addBeveledBrick("brick-c3-left-1", 0.48, [-1.03, y3, 0], [0, 0, 0], 1);
   addBrokenBrick("brick-c3-left-break", 0.32, [-0.62, y3, 0], "right", [0, 0, -0.03], 2);

   addMortarLayer("joint-c3-left--1.275", 0.018, [-1.275, y3, 0], wallD * 0.92, brickH * 0.92, 1);
   addMortarLayer("joint-c3-left--0.785", 0.018, [-0.785, y3, 0], wallD * 0.92, brickH * 0.92, 2);

   // Right standing section
   addBrokenBrick("brick-c3-right-break", 0.34, [0.70, y3, 0], "left", [0, 0, 0.03], 3);
   addBeveledBrick("brick-c3-right-1", 0.48, [1.12, y3, 0], [0, 0, 0], 4);
   addBeveledBrick("brick-c3-right-end", 0.16, [1.45, y3, 0], [0, 0, 0], 5);

   addMortarLayer("joint-c3-right-0.875", 0.018, [0.875, y3, 0], wallD * 0.92, brickH * 0.92, 3);
   addMortarLayer("joint-c3-right-1.365", 0.018, [1.365, y3, 0], wallD * 0.92, brickH * 0.92, 0);

   // Bed mortar between Course 3 and 4
   addMortarLayer("mortar-c3-left", 0.76, [-1.12, y3 + brickH / 2 + bedH / 2, 0], wallD * 0.95, bedH, 0);
   addMortarLayer("mortar-c3-right", 0.74, [1.14, y3 + brickH / 2 + bedH / 2, 0], wallD * 0.95, bedH, 1);
   addCrumblyMortarCrust("mortar-c3-step-l", 0.18, [-0.50, y3 + brickH / 2 + bedH / 2, 0], wallD * 0.90, bedH);
   addCrumblyMortarCrust("mortar-c3-step-r", 0.18, [0.62, y3 + brickH / 2 + bedH / 2, 0], wallD * 0.90, bedH);

   // -------------------------------------------------------------------------
   // 5. COURSE 4 (y ~ 0.796)
   // -------------------------------------------------------------------------
   const y4 = y3 + courseStep;

   // Left section
   addBeveledBrick("brick-c4-left-0", 0.48, [-1.28, y4, 0], [0, 0, 0], 6);
   addBrokenBrick("brick-c4-left-break", 0.32, [-0.87, y4, 0], "right", [0, 0, -0.04], 7);
   addMortarLayer("joint-c4-left--1.035", 0.018, [-1.035, y4, 0], wallD * 0.92, brickH * 0.92, 1);

   // Right section
   addBrokenBrick("brick-c4-right-break", 0.30, [0.90, y4, 0], "left", [0, 0, 0.04], 8);
   addBeveledBrick("brick-c4-right-1", 0.46, [1.29, y4, 0], [0, 0, 0], 0);
   addMortarLayer("joint-c4-right-1.055", 0.018, [1.055, y4, 0], wallD * 0.92, brickH * 0.92, 2);

   // Bed mortar between Course 4 and 5
   addMortarLayer("mortar-c4-left", 0.48, [-1.27, y4 + brickH / 2 + bedH / 2, 0], wallD * 0.95, bedH, 2);
   addMortarLayer("mortar-c4-right", 0.48, [1.28, y4 + brickH / 2 + bedH / 2, 0], wallD * 0.95, bedH, 3);
   addCrumblyMortarCrust("mortar-c4-step-l", 0.16, [-0.76, y4 + brickH / 2 + bedH / 2, 0], wallD * 0.90, bedH);
   addCrumblyMortarCrust("mortar-c4-step-r", 0.16, [0.82, y4 + brickH / 2 + bedH / 2, 0], wallD * 0.90, bedH);

   // -------------------------------------------------------------------------
   // 6. COURSE 5 (Top Course: y ~ 0.973)
   // -------------------------------------------------------------------------
   const y5 = y4 + courseStep;

   // Left topmost brick (full intact brick on top-left, right corner cracked/chipped)
   addBrokenBrick("brick-c5-top-left", 0.47, [-1.27, y5, 0], "right", [0, 0, 0], 1);
   // Chipped corner piece on top-left brick
   const chipTopL = createRubbleChunk(0.030, 0.7, 0.8);
   chipTopL.translate(-1.05, y5 + 0.025, 0.02);
   addPart("brick-c5-chip-top-left", chipTopL, BRICK_COLORS[2]);

   // Right topmost brick & adjacent piece
   addBeveledBrick("brick-c5-top-right", 0.44, [1.30, y5, 0], [0, 0, 0], 3);
   addBrokenBrick("brick-c5-top-right-adj", 0.24, [0.95, y5, 0], "left", [0, 0, 0.02], 4);
   addMortarLayer("joint-c5-right-1.075", 0.018, [1.075, y5, 0], wallD * 0.92, brickH * 0.92, 0);

   const chipTopR = createRubbleChunk(0.028, 0.6, 0.85);
   chipTopR.translate(0.83, y5 + 0.02, 0.02);
   addPart("brick-c5-chip-top-right", chipTopR, BRICK_COLORS[5]);

   // -------------------------------------------------------------------------
   // 7. FALLEN BRICKS IN FOREGROUND (Faithfully placed matching the reference)
   // -------------------------------------------------------------------------

   // Brick A: Far-left full brick lying flat on ground
   addBeveledBrick("fallen-brick-far-left", 0.48, [-1.42, 0.078, 0.48], [0.02, 0.14, 0.02], 5, 0.26);

   // Brick B: Mid-left half brick with mortar adhering to one end
   addBeveledBrick("fallen-brick-mid-left", 0.28, [-0.88, 0.078, 0.48], [-0.03, -0.22, 0.02], 6, 0.25);
   const mortarPatchB = createRubbleChunk(0.034, 0.4, 0.85);
   mortarPatchB.translate(-0.73, 0.065, 0.50);
   addPart("fallen-mortar-patch-b", mortarPatchB, MORTAR_COLORS[1]);

   // Brick C: ICONIC Tilted Brick (propped up at an angle in front of breach)
   // Left end rests on ground at x ~ -0.60, y ~ 0.04
   // Right end is raised up in air towards wall breach at x ~ -0.16, y ~ 0.22
   addBeveledBrick(
      "fallen-brick-tilted-center",
      0.48,
      [-0.38, 0.130, 0.38],
      [0.08, -0.12, 0.38],
      7,
      0.26
   );
   // Rubble prop stone underneath Brick C supporting the tilt
   const propStone = createRubbleChunk(0.048, 0.6, 0.8);
   propStone.translate(-0.48, 0.038, 0.34);
   addPart("fallen-prop-stone-c", propStone, MORTAR_COLORS[0]);

   // Brick D: Chunk lying near center breach
   addBrokenBrick(
      "fallen-brick-center-chunk",
      0.30,
      [-0.08, 0.078, 0.44],
      "right",
      [0.03, 0.16, -0.02],
      0,
      0.25
   );
   const mortarPatchD = createRubbleChunk(0.030, 0.4, 0.8);
   mortarPatchD.translate(0.08, 0.065, 0.44);
   addPart("fallen-mortar-patch-d", mortarPatchD, MORTAR_COLORS[2]);

   // Brick E: Mid-right half brick lying flat
   addBrokenBrick(
      "fallen-brick-mid-right",
      0.26,
      [0.34, 0.076, 0.39],
      "left",
      [0.02, 0.26, 0.03],
      1,
      0.24
   );
   const mortarPatchE = createRubbleChunk(0.028, 0.4, 0.75);
   mortarPatchE.translate(0.20, 0.065, 0.39);
   addPart("fallen-mortar-patch-e", mortarPatchE, MORTAR_COLORS[3]);

   // Brick F: Far-right full brick lying flat
   addBeveledBrick("fallen-brick-far-right", 0.48, [0.94, 0.078, 0.48], [-0.02, -0.14, 0.02], 2, 0.26);

   // -------------------------------------------------------------------------
   // 8. SCATTERED DEBRIS, MORTAR CRUMBS & SMALL RUBBLE CHIPS
   // -------------------------------------------------------------------------
   const rubbleSpecs: { pos: Point; r: number; color: ColorRepresentation }[] = [
      // Near Brick A (far left)
      { pos: [-1.22, 0.028, 0.58], r: 0.032, color: BRICK_COLORS[0] },
      { pos: [-1.55, 0.022, 0.32], r: 0.024, color: MORTAR_COLORS[1] },

      // Near Brick B (mid left)
      { pos: [-1.02, 0.025, 0.36], r: 0.028, color: BRICK_COLORS[3] },
      { pos: [-0.68, 0.030, 0.34], r: 0.032, color: MORTAR_COLORS[2] },
      { pos: [-0.62, 0.022, 0.56], r: 0.025, color: BRICK_COLORS[4] },

      // Around tilted Brick C and breach center
      { pos: [-0.42, 0.022, 0.62], r: 0.024, color: BRICK_COLORS[1] },
      { pos: [-0.27, 0.028, 0.32], r: 0.028, color: MORTAR_COLORS[0] },
      { pos: [-0.18, 0.022, 0.58], r: 0.022, color: BRICK_COLORS[2] },
      { pos: [-0.04, 0.026, 0.54], r: 0.026, color: MORTAR_COLORS[3] },
      { pos: [0.08, 0.032, 0.32], r: 0.032, color: BRICK_COLORS[5] },
      { pos: [0.16, 0.022, 0.48], r: 0.022, color: BRICK_COLORS[6] },

      // Near Brick E and F (mid/far right)
      { pos: [0.46, 0.026, 0.56], r: 0.028, color: MORTAR_COLORS[1] },
      { pos: [0.58, 0.022, 0.36], r: 0.024, color: BRICK_COLORS[7] },
      { pos: [0.72, 0.028, 0.35], r: 0.030, color: MORTAR_COLORS[2] },
      { pos: [1.22, 0.022, 0.38], r: 0.024, color: BRICK_COLORS[0] },
      { pos: [1.38, 0.022, 0.55], r: 0.022, color: MORTAR_COLORS[0] },

      // On top of the broken steps inside the wall breach
      { pos: [-0.05, y1 + 0.03, 0.04], r: 0.028, color: BRICK_COLORS[3] },
      { pos: [0.22, y1 + 0.025, -0.03], r: 0.026, color: MORTAR_COLORS[1] },
      { pos: [-0.36, y2 + 0.025, 0.03], r: 0.025, color: BRICK_COLORS[4] },
      { pos: [0.52, y2 + 0.025, 0.02], r: 0.024, color: MORTAR_COLORS[2] },
   ];

   for (const [idx, spec] of rubbleSpecs.entries()) {
      const chunk = createRubbleChunk(spec.r, 0.65, 0.85);
      chunk.translate(...spec.pos);
      addPart(`rubble-${idx}`, chunk, spec.color, 0.08);
   }

   const model = b.finish("enclosure-wall-brick-broken", "assets/reference-render/objetcs/templetes/broken-brick-wall.jpg");
   model.material.roughness = 0.92;
   model.material.metalness = 0.02;
   return model;
}
