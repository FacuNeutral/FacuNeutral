import { describe, expect, it } from "vitest";
import { ENCLOSURE_MODELS, ENCLOSURE_VARIANTS, OPEN_GATE_MODEL, OPEN_DOUBLE_GATE_MODEL, createEnclosureModel, poseGate } from "./enclosureModel";
import { MAIN_ENCLOSURE, MAIN_FOOTPRINT, MAIN_GRID, mainGroundType } from "../../../scene/config/mainScene";

describe("reference enclosure kit", () => {
   it("swings both gate variants through 90 degrees and returns exactly to the closed pose", () => {
      for (const variant of ["gate", "double-gate"] as const) {
         const closed = ENCLOSURE_MODELS[variant].geometry;
         const geometry = closed.clone();
         const source = closed.getAttribute("position");
         const original = Array.from(source.array);
         for (const progress of [0.5, 1, 0.25, 0]) {
            poseGate(geometry, closed, variant, progress);
            const positions = geometry.getAttribute("position");
            for (const part of closed.userData.parts) {
               if (part.name.includes("post")) {
                  const start = part.start * 3, end = (part.start + part.count) * 3;
                  expect(Array.from(positions.array.slice(start, end))).toEqual(original.slice(start, end));
               } else {
                  const i = part.start;
                  const side = variant === "gate" || part.name.startsWith("double-left") ? -1 : 1;
                  const hinge = variant === "gate" ? -1.4 : side * 1.35;
                  const x = source.getX(i) - hinge, z = source.getZ(i);
                  const angle = side * progress * Math.PI / 2;
                  expect(positions.getX(i)).toBeCloseTo(hinge + x * Math.cos(angle) + z * Math.sin(angle));
                  expect(positions.getZ(i)).toBeCloseTo(z * Math.cos(angle) - x * Math.sin(angle));
                  expect(positions.getY(i)).toBe(source.getY(i));
               }
            }
         }
         expect(Array.from(geometry.getAttribute("position").array)).toEqual(original);
         expect(Array.from(source.array)).toEqual(original);
         geometry.dispose();
      }
   });
   it("keeps every variant grounded, finite and independently inspectable", () => {
      for (const variant of ENCLOSURE_VARIANTS) {
         const model = ENCLOSURE_MODELS[variant];
         expect(model.geometry.boundingBox!.min.y).toBeCloseTo(0);
         expect(Array.from(model.geometry.getAttribute("position").array).every(Number.isFinite)).toBe(true);
         const root = createEnclosureModel(variant);
         const runtime = root.userData.sculptRuntime;
         expect(runtime.destructionGroups).toContain(runtime.pickPart(0));
         runtime.setExploded(0.2);
         expect(root.children.filter((part) => part.visible).length).toBe(runtime.destructionGroups.length);
         runtime.setExploded(0);
         expect(root.children.filter((part) => part.visible).length).toBe(1);
      }
   });
   it("opens the gate leaf without moving its support posts", () => {
      const closed = ENCLOSURE_MODELS.gate.geometry;
      const open = OPEN_GATE_MODEL.geometry;
      for (const part of closed.userData.parts) {
         if (!part.name.includes("post")) continue;
         const start = part.start * 3, end = (part.start + part.count) * 3;
         expect(Array.from(open.getAttribute("position").array.slice(start, end)))
            .toEqual(Array.from(closed.getAttribute("position").array.slice(start, end)));
      }
      expect(open.boundingBox!.max.z).toBeGreaterThan(2);
   });
   it("closes both outer perimeters and leaves one connecting gate", () => {
      const sections = Object.values(MAIN_ENCLOSURE).flat();
      // 30 outer sections and five divider sections, including the narrow double gate.
      expect(sections).toHaveLength(35);
      expect(MAIN_ENCLOSURE.gate).toHaveLength(1);
      expect(MAIN_ENCLOSURE.gate[0].position).toEqual([15.75, 0, -6.75]);
      expect(MAIN_ENCLOSURE["double-gate"][0].position).toEqual([-0.75, 0, 0.75]);
      expect(MAIN_FOOTPRINT.penArea).toBe(180);
      expect(MAIN_FOOTPRINT.gardenArea).toBe(270);
   });
   it("aligns every perimeter segment to tile seams and covers complete floor tiles", () => {
      for (const placement of Object.values(MAIN_ENCLOSURE).flat()) {
         for (const value of [placement.position![0], placement.position![2]]) {
            expect(value / 1.5 + 0.5).toBeCloseTo(Math.round(value / 1.5 + 0.5));
         }
      }
      let dirt = 0, grass = 0;
      for (let x = MAIN_GRID.penStart; x < MAIN_GRID.gardenEnd; x++) {
         for (let z = MAIN_GRID.back; z < MAIN_GRID.front; z++) {
            const type = mainGroundType(x, z);
            if (type === "dirt") dirt++; else if (type === "grass") grass++;
         }
      }
      expect(dirt * 1.5 ** 2).toBe(MAIN_FOOTPRINT.penArea);
      expect(grass * 1.5 ** 2).toBe(MAIN_FOOTPRINT.gardenArea);
      expect(mainGroundType(MAIN_GRID.penStart - 1, 0)).toBe("grass");
      expect(mainGroundType(MAIN_GRID.penStart, 0)).toBe("dirt");
      expect(mainGroundType(MAIN_GRID.divider - 1, 0)).toBe("dirt");
      expect(mainGroundType(MAIN_GRID.divider, 0)).toBe("grass");
   });
   it("uses dirt for the pen, grass for the garden and stone along the house paths", () => {
      expect(mainGroundType(-3, 0)).toBe("dirt");
      expect(mainGroundType(3, 0)).toBe("grass");
      expect(mainGroundType(10, -7)).toBe("stone");
      for (const x of [-7, 1, 10]) expect(mainGroundType(x, -11)).toBe("stone");
      expect(mainGroundType(-10, 2)).toBe("grass");
   });
   it("keeps the double gate wall-height and swings its leaves in opposite directions", () => {
      const closed = ENCLOSURE_MODELS["double-gate"].geometry;
      const open = OPEN_DOUBLE_GATE_MODEL.geometry;
      expect(closed.boundingBox!.max.y).toBeCloseTo(1.92);
      for (const part of closed.userData.parts) {
         const start = part.start * 3, end = (part.start + part.count) * 3;
         if (part.name.includes("post")) {
            expect(Array.from(open.getAttribute("position").array.slice(start, end)))
               .toEqual(Array.from(closed.getAttribute("position").array.slice(start, end)));
         } else if (part.name.includes("handle-plate")) {
            const positions = open.getAttribute("position");
            expect(Math.abs(positions.getX(part.start))).toBeGreaterThan(0.8);
            expect(positions.getZ(part.start)).toBeGreaterThan(0.9);
         }
      }
   });
});
