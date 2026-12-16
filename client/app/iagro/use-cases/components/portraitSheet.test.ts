import { describe, expect, it } from "vitest";
import { portraitSheet, resolvePortraitAsset } from "./portraitSheet";
import { portraitDatabaseSchema, portraitResource } from "@/iagro/use-cases/canvas/data/portraitAnimations";
import database from "@/iagro/use-cases/canvas/data/portrait-animations.json";

describe("portrait sheet cells", () => {
  it("resolves one shared asset while retaining distinct crop identities", () => {
    const c = portraitDatabaseSchema.parse(database).characters[0];
    c.frames = c.frames.slice(0, 2);
    c.frames.forEach((f, i) => {
      f.original = `sensor-man/originals/idle.png#xywh=${i * 627},0,627,627`;
      f.reduced = `sensor-man/idle.png#xywh=${i * 300},0,300,300`;
    });
    c.base = c.frames[0].id;
    c.clips = [{ id: "idle", name: "Idle", durationMs: 240, pauseMs: 0, repeat: 1, frames: c.frames.map(f => ({ frameId: f.id })) }];
    c.sequence = ["idle"];
    expect(portraitDatabaseSchema.safeParse({ schemaVersion: 1, characters: [c] }).success).toBe(true);
    const r = portraitResource(c, p => `/assets/${p}`, true);
    expect(r.clips[0].frames[0].src).not.toBe(r.clips[0].frames[1].src);
    expect(portraitSheet(r.clips[0].frames[1].src)).toEqual({ url: "/assets/sensor-man/originals/idle.png", crop: [627, 0, 627, 627] });
    expect(resolvePortraitAsset("missing.png#xywh=0,0,300,300", () => "")).toBe("");
    c.frames[0].original = "sensor-man/originals/idle.png#xywh=0,0,0,627";
    expect(portraitDatabaseSchema.safeParse({ schemaVersion: 1, characters: [c] }).success).toBe(false);
  });
});
