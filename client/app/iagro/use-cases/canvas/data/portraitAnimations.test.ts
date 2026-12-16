import { describe, expect, it } from "vitest";
import database from "./portrait-animations.json";
import { portraitDatabaseSchema, portraitResource, scenarioPortrait } from "./portraitAnimations";
import { createPortraitTimeline } from "@/iagro/use-cases/components/portraitTimeline";

describe("authored portrait animations", () => {
  it("plays each scenario's chosen character and clip without changing the authored cycle", () => {
    const parsed = portraitDatabaseSchema.parse(database);
    const character = parsed.characters[1];
    const originalSequence = [...character.sequence];
    const clip = character.clips[0];
    const selected = scenarioPortrait(parsed, character.id, clip.id);
    expect(selected.character.id).toBe(character.id);
    expect(selected.playback.sequence).toEqual([clip.id]);
    expect(portraitResource(selected.playback, p => p).clips).toHaveLength(1);
    expect(character.sequence).toEqual(originalSequence);
    expect(scenarioPortrait(parsed, character.id, "cycle").playback.sequence).toEqual(originalSequence);
    expect(portraitResource(scenarioPortrait(parsed, character.id, "none").playback, p => p).clips).toEqual([]);
    expect(scenarioPortrait(parsed, "deleted-character", "deleted-clip").character.id).toBe("farmer");
    expect(scenarioPortrait(parsed, character.id, "deleted-clip").animation).toBe("cycle");
  });
  it("keeps weather previews per character and defaults legacy entries to no event", () => {
    const legacy = structuredClone(database);
    const parsed = portraitDatabaseSchema.parse(legacy);
    expect(parsed.characters[0].previewWeather).toBe("none");
    parsed.characters[0].previewWeather = "wind";
    expect(portraitDatabaseSchema.parse(parsed).characters[0].previewWeather).toBe("wind");
    parsed.characters[0].previewWeather = "straw";
    expect(portraitDatabaseSchema.parse(parsed).characters[0].previewWeather).toBe("straw");
    expect(portraitDatabaseSchema.safeParse({ ...parsed, characters: [{ ...parsed.characters[0], previewWeather: "storm" }] }).success).toBe(false);
  });
  it("preserves the chat cycle and resolves originals independently of reduced assets", () => {
    const parsed = portraitDatabaseSchema.parse(database);
    const c = parsed.characters[0];
    const timeline = createPortraitTimeline(portraitResource(c, path => path, true));
    expect(timeline.reduce((n, f) => n + f.durationMs, 0)).toBeGreaterThan(0);
    expect(timeline.every(f => f.src.includes("/originals/"))).toBe(true);
    expect(c.clips.every(clip => clip.pauseMs === 0)).toBe(true);
    expect(portraitResource(c, path => path).base).not.toContain("/originals/");
  });
  it("inherits the general duration while preserving individual overrides", () => {
    const c = portraitDatabaseSchema.parse(database).characters[0];
    c.sequence = [c.clips[0].id];
    c.clips[0].pauseMs = 0;
    c.clips[0].frames = [{ frameId: c.base }, { frameId: c.base, durationMs: 85 }];
    c.clips[0].durationMs = 65;
    expect(createPortraitTimeline(portraitResource(c, p => p)).map(f => f.durationMs)).toEqual([65, 85]);
    c.clips[0].durationMs = 100;
    expect(createPortraitTimeline(portraitResource(c, p => p)).map(f => f.durationMs)).toEqual([100, 85]);
    delete c.clips[0].frames[1].durationMs;
    expect(createPortraitTimeline(portraitResource(c, p => p)).map(f => f.durationMs)).toEqual([100, 100]);
  });
  it("rejects unknown references, unsafe paths and excessive expansion before persistence", () => {
    const unknown = structuredClone(database); unknown.characters[0].sequence[0] = "missing";
    expect(portraitDatabaseSchema.safeParse(unknown).success).toBe(false);
    const path = structuredClone(database); path.characters[0].frames[0].original = "../../other.png";
    expect(portraitDatabaseSchema.safeParse(path).success).toBe(false);
    const runaway = structuredClone(database); runaway.characters[0].clips[0].repeat = 999;
    expect(portraitDatabaseSchema.safeParse(runaway).success).toBe(false);
  });
});
