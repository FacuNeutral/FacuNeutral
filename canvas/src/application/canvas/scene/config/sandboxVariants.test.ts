import { describe, expect, it } from "vitest";
import { createSandboxScenario } from "./sandboxScenarios";
import { changeSandboxObject, changeSandboxVariant } from "./sandboxVariants";

describe("sandbox variant transitions", () => {
   it("only allows the rooster to retain crow when switching variants", () => {
      const slot = { ...createSandboxScenario("flock").slots[2], animation: "crow" as const };
      expect(changeSandboxVariant(slot, "rooster").animation).toBe("crow");
      expect(changeSandboxVariant(slot, "white").animation).toBe("idle");
      expect(changeSandboxVariant(slot, "moss")).toBe(slot);
   });

   it("resets incompatible variant and animation when switching object types", () => {
      const slot = { ...createSandboxScenario("flock").slots[2], animation: "crow" as const };
      expect(changeSandboxObject(slot, "tree")).toMatchObject({ object: "tree", variant: "apple", animation: "static" });
      expect(changeSandboxObject(slot, "farmer")).toMatchObject({ object: "farmer", variant: undefined, animation: "wait" });
   });

   it("keeps scenario variant edits isolated from other slots and preset templates", () => {
      const state = createSandboxScenario("flock");
      state.slots[0] = changeSandboxVariant(state.slots[0], "rooster");
      state.slots[0].secondary.length = 0;
      expect(state.slots[1].variant).toBe("white");
      expect(createSandboxScenario("flock").slots.map((slot) => slot.variant)).toEqual(["brown", "white", "rooster"]);
      expect(createSandboxScenario("flock").slots[0].secondary.length).toBeGreaterThan(0);
   });

   it("defaults vegetation and trees to a gentle breeze and clears incompatible wind state", () => {
      const state = createSandboxScenario("environment");
      expect(state.slots.filter((entry) => ["round-leaf", "long-leaf", "flowers"].includes(entry.object))
         .map((entry) => entry.animation)).toEqual(["static", "static", "static"]);
      const windyPlant = { ...state.slots[2], animation: "strong-wind" as const };
      expect(changeSandboxObject(windyPlant, "flowers").animation).toBe("static");
      expect(changeSandboxObject(windyPlant, "tree").animation).toBe("static");
      expect(changeSandboxObject(windyPlant, "chicken").animation).toBe("idle");
      expect(createSandboxScenario("environment").slots[2].animation).toBe("static");
   });
});
