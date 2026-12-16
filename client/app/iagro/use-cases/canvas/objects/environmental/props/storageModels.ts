import { CylinderGeometry, TorusGeometry, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PrimaryBuilder, type Point } from "../../primary/primaryGeometry";
import type { EnvironmentModel } from "../../../shared/environmentModel";
import { ENCLOSURE_WOOD_COLOR, ENCLOSURE_WOOD_EDGE_COLOR } from "../../primary/enclosure/enclosureModel";

// Original reference-inspired props. All dimensions are in canvas world units;
// +Z faces the viewer, Y is up. Shared batches retain semantic part ranges.
const timber = ENCLOSURE_WOOD_COLOR, edge = ENCLOSURE_WOOD_EDGE_COLOR, iron = "#56616a";
class StorageBuilder extends PrimaryBuilder {
   finish(name: string, source: string): EnvironmentModel {
      const model = super.finish(name, source);
      // Match the structures' live hue/brightness, including saved adjustments.
      model.material.userData.textureGroup = "enclosure";
      return model;
   }
   plank(name: string, size: Point, position: Point, color = timber, rotation: Point = [0, 0, 0], radius = 0.008) {
      const g = new RoundedBoxGeometry(...size, 1, Math.min(radius, ...size.map(v => v / 3)));
      g.rotateX(rotation[0]); g.rotateY(rotation[1]); g.rotateZ(rotation[2]); g.translate(...position);
      this.add(name, g, color, 0.025);
   }
   part(name: string, g: BufferGeometry, p: Point, color: string, r: Point = [0, 0, 0]) {
      g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]); g.translate(...p);
      this.add(name, g, color, 0.025);
   }
   bolt(name: string, p: Point, side = false) {
      this.part(`${name}-bolt`, new CylinderGeometry(0.014, 0.018, 0.009, 8), p, "#939b9d", side ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]);
   }
}

function towel(b: StorageBuilder, name: string, x: number, y: number, z: number, width: number, depth: number) {
   // Two folded lips and a dark inset communicate a fold without extra towels.
   b.plank(`${name}-bedding-fold`, [width, 0.067, depth], [x, y, z], "#cfaf79", [0, 0, 0], 0.025);
   b.plank(`${name}-bedding-lip`, [width * .94, .018, depth * .98], [x, y - .021, z + .006], "#b99a69", [0, 0, 0], .009);
   for (const offset of [-.30, .30]) {
      for (const delta of [-.009, .009]) {
         b.plank(`${name}-bedding-stripe-${offset}-${delta}`, [.009, .002, depth - .045], [x + width * offset + delta, y + .034, z], "#ad5440", [0, 0, 0], .0005);
      }
   }
   // Fine warp/weft lines are geometry, so cloth stays procedural in every view.
   for (let i = 0; i < 22; i++) {
      b.box(`${name}-bedding-weft-${i}`, [width - .04, .0007, .0008], [x, y + .035, z - depth / 2 + .025 + i * (depth - .05) / 21], "#dfc395");
   }
}

function chest(open: boolean) {
   const b = new StorageBuilder();
   const w = 1, d = .66, h = .53;
   b.plank("bottom-timber", [w - .08, .065, d - .05], [0, .065, 0], "#995025");
   for (const x of [-.445, .445]) for (const z of [-.275, .275]) {
      b.plank(`corner-${x}-${z}`, [.10, h, .11], [x, h / 2, z], edge);
      for (const y of [.12, .43]) {
         b.plank(`corner-strap-metal-${x}-${z}-${y}`, [.106, .055, .119], [x, y, z], iron, [0, 0, 0], .003);
         b.bolt(`front-${x}-${z}-${y}`, [x, y, z + Math.sign(z) * .064]);
         b.bolt(`side-${x}-${z}-${y}`, [x + Math.sign(x) * .058, y, z], true);
      }
   }
   for (const x of [-.31, .31]) {
      b.plank(`rear-hinge-metal-${x}`, [.075, .10, .014], [x, .50, -.315], iron);
      b.part(`hinge-pin-${x}`, new CylinderGeometry(.016, .016, .09, 8), [x, .535, -.325], iron, [0, 0, Math.PI / 2]);
   }
   b.plank("front-latch-metal", [.075, .105, .016], [0, .48, .321], iron);
   b.bolt("latch-pin", [0, .49, .335]);
   if (!open) b.part("latch-ring-metal", new TorusGeometry(.029, .007, 5, 12), [0, .42, .344], "#899397");
   if (open) {
      for (let i = 0; i < 3; i++) {
         const y = .145 + i * .145;
         for (const z of [-.285, .285]) b.plank(`wall-${z}-${i}`, [.82, .139, .05], [0, y, z]);
         for (const x of [-.445, .445]) b.plank(`end-${x}-${i}`, [.05, .139, .46], [x, y, 0]);
      }
      towel(b, "left", -.214, .485, .015, .38, .43);
      towel(b, "right", .214, .483, .015, .38, .43);
   } else {
      for (const z of [-.285, .285]) {
         for (let i = 0; i < 6; i++) b.plank(`slat-${z}-${i}`, [.104, .355, .048], [-.34 + i * .136, .29, z]);
         for (const y of [.10, .48]) b.plank(`rail-${z}-${y}`, [.83, .075, .068], [0, y, z + Math.sign(z) * .016], edge);
         b.plank(`diagonal-${z}`, [.80, .073, .037], [0, .29, z + Math.sign(z) * .055], timber, [0, 0, -.43]);
      }
      for (const x of [-.445, .445]) {
         for (let i = 0; i < 4; i++) b.plank(`side-slat-${x}-${i}`, [.045, .355, .085], [x, .29, -.18 + i * .12]);
         for (const y of [.10, .48]) b.plank(`side-rail-${x}-${y}`, [.065, .075, .49], [x, y, 0], edge);
      }
   }
   // Lid pieces are authored in hinge-local space, then transformed together.
   const lid = new StorageBuilder();
   for (let i = 0; i < 5; i++) lid.plank(`lid-board-${i}`, [.99, .047, .126], [0, .0235, .066 + i * .13], i % 2 ? timber : edge);
   for (const x of [-.34, .34]) {
      lid.plank(`lid-batten-${x}`, [.09, .031, .66], [x, .061, .325]);
      for (const z of [.065, .585]) lid.part(`lid-pin-${x}-${z}`, new CylinderGeometry(.016, .019, .012, 8), [x, .082, z], iron);
   }
   const lidModel = lid.finish("storage-lid", "User storage chest reference");
   const g = lidModel.geometry.clone();
   // finish grounds the local geometry; its min Y was zero already.
   g.rotateX(open ? -1.93 : 0); g.translate(0, .535, -.325);
   // Retain the lid's existing pigments and timber mask without repainting it.
   const body = b.finish(open ? "towel-chest" : "closed-chest", "User storage chest references");
   lidModel.geometry.dispose(); lidModel.material.dispose();
   return combine(body, g, "lid");
}

function combine(model: EnvironmentModel, part: BufferGeometry, name: string) {
   const old = model.geometry;
   const ranges = old.userData.parts;
   model.geometry = mergeGeometries([old, part])!;
   model.geometry.userData = { ...old.userData, parts: [...ranges, { name, start: old.getAttribute("position").count, count: part.getAttribute("position").count }] };
   model.geometry.computeBoundingBox(); model.geometry.computeBoundingSphere();
   old.dispose(); part.dispose();
   return model;
}

function tray(b: StorageBuilder, name: string, x: number, y: number) {
   b.plank(`${name}-bedding-carton`, [.34, .014, .32], [x, y, 0], "#bda77e", [0, 0, 0], .01);
   for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
      b.part(`${name}-bedding-cell-${row}-${col}`, new CylinderGeometry(.012, .034, .04, 5), [x - .12 + col * .08, y + .027, -.102 + row * .102], "#cdb992");
   }
}

function rack() {
   const b = new StorageBuilder();
   for (const x of [-.44, .44]) for (const z of [-.19, .19]) {
      b.plank(`rack-post-${x}-${z}`, [.078, .98, .078], [x, .49, z], edge);
      for (const y of [.10, .40, .70, .92]) b.bolt(`rack-${x}-${z}-${y}`, [x, y, z + Math.sign(z) * .043]);
   }
   for (const y of [.10, .40, .70]) {
      for (let i = 0; i < 4; i++) b.plank(`shelf-${y}-${i}`, [.84, .032, .095], [0, y, -.15 + i * .10]);
      for (const z of [-.198, .198]) b.plank(`shelf-apron-${y}-${z}`, [.85, .055, .04], [0, y - .021, z]);
      for (const x of [-.44, .44]) b.plank(`shelf-end-${y}-${x}`, [.05, .055, .36], [x, y - .021, 0]);
   }
   for (const y of [.80, .93]) b.plank(`rack-back-${y}`, [.85, .095, .034], [0, y, -.205]);
   for (const x of [-.215, .215]) {
      for (let i = 0; i < 3; i++) tray(b, `lower-${x}-${i}`, x, .13 + i * .045);
      for (let i = 0; i < 2; i++) towel(b, `shelf-${x}-${i}`, x, .455 + i * .072, 0, .35, .30);
   }
   for (let i = 0; i < 3; i++) tray(b, `upper-${i}`, -.22, .73 + i * .045);
   // Open woven basket: alternating elliptical courses, uprights and arched handle.
   for (let i = 0; i < 8; i++) {
      const ring = new TorusGeometry(.103 + i * .0015, .006, 4, 24);
      ring.rotateX(Math.PI / 2); ring.scale(1.30, 1, .90);
      b.part(`basket-bedding-weave-${i}`, ring, [.225, .735 + i * .016, .005], i % 2 ? "#b67b34" : "#c99247");
   }
   for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      b.plank(`basket-bedding-stake-${i}`, [.008, .14, .008], [.225 + Math.cos(a) * .14, .79, .005 + Math.sin(a) * .10], "#97602a");
   }
   const handle = new TorusGeometry(.123, .009, 5, 20, Math.PI);
   b.part("basket-bedding-handle", handle, [.225, .846, .005], "#c18a3b");
   return b.finish("storage-rack", "User storage shelf reference");
}

export const STORAGE_MODELS = { "bags-chest": chest(true), "chicken-cage": chest(false), rack: rack() };
