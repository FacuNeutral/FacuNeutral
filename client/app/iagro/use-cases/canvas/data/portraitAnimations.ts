import { z } from "zod";
import { resolvePortraitAsset } from "../../components/portraitSheet";
import type { PortraitResource } from "@/iagro/use-cases/components/portraitTimeline";

const id = z.string().regex(/^[a-z0-9-]+$/).max(80);
const asset = z.string().regex(/^[a-z0-9-]+\/(?:originals\/)?[a-z0-9-]+\.png(?:#xywh=\d+,\d+,[1-9]\d{0,3},[1-9]\d{0,3})?$/);
const review = z.object({ status: z.enum(["pending", "approved", "rejected"]), note: z.string().max(2000), sha256: z.string().regex(/^(?:[a-f0-9]{64})?$/) }).refine(r => r.status === "pending" || r.sha256.length === 64, "Review requires the original hash");
export const portraitDatabaseSchema = z.object({
  schemaVersion: z.literal(1),
  characters: z.array(z.object({
    id, name: z.string().min(1).max(100), base: id,
    previewWeather: z.enum(["none", "rain", "hail", "wind", "wind-soft", "straw", "feathers"]).default("none"),
    frames: z.array(z.object({ id, original: asset, reduced: asset, review })).min(1).max(100),
    clips: z.array(z.object({ id, name: z.string().min(1).max(100), durationMs: z.number().int().min(16).max(10000).default(65), pauseMs: z.number().int().min(0).max(60000), repeat: z.number().int().min(1).max(10), frames: z.array(z.object({ frameId: id, durationMs: z.number().int().min(16).max(10000).optional() })).min(1).max(100) })).min(1).max(30),
    sequence: z.array(id).min(1).max(30),
  })).min(1).max(20),
}).superRefine((db, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  if (new Set(db.characters.map(c => c.id)).size !== db.characters.length) fail("Duplicate character IDs");
  for (const c of db.characters) {
    const frames = new Set(c.frames.map(f => f.id));
    const clips = new Set(c.clips.map(f => f.id));
    if (frames.size !== c.frames.length || clips.size !== c.clips.length) fail("Duplicate frame or clip IDs");
    if (!frames.has(c.base) || c.sequence.some(s => !clips.has(s)) || c.clips.some(clip => clip.frames.some(f => !frames.has(f.frameId)))) fail("Unknown frame or clip reference");
    if (c.frames.some(f => !f.original.includes("/originals/") || f.reduced.includes("/originals/"))) fail("Originals and reduced images must be separate");
    const duration = c.sequence.reduce((sum, clipId) => { const clip = c.clips.find(x => x.id === clipId)!; return sum + (clip ? clip.repeat * (clip.pauseMs + clip.frames.reduce((n, f) => n + (f.durationMs ?? clip.durationMs), 0)) : 0); }, 0);
    if (duration > 600000) fail("Cycle exceeds ten minutes");
  }
});
export type PortraitDatabase = z.infer<typeof portraitDatabaseSchema>;
export type PortraitCharacter = PortraitDatabase["characters"][number];
/** Resolve removed character/clip references without breaking saved scenarios. */
export function scenarioPortrait(database: PortraitDatabase, characterId: string, animationId: string) {
  const character = database.characters.find(c => c.id === characterId)
    ?? database.characters.find(c => c.id === "farmer") ?? database.characters[0];
  const animation = animationId === "none" || character.clips.some(c => c.id === animationId)
    ? animationId : "cycle";
  return { character, animation, playback: { ...character,
    sequence: animation === "none" ? [] : animation === "cycle" ? character.sequence : [animation],
  } };
}
export function portraitResource(character: PortraitCharacter, resolve: (file: string) => string, original = false): PortraitResource {
  const src = (id: string) => { const f = character.frames.find(f => f.id === id)!; return resolvePortraitAsset(original ? f.original : f.reduced, resolve); };
  return { base: src(character.base), clips: character.sequence.map(id => {
    const clip = character.clips.find(c => c.id === id)!;
    return { pauseMs: clip.pauseMs, repeat: clip.repeat, frames: clip.frames.map(f => ({ src: src(f.frameId), durationMs: f.durationMs ?? clip.durationMs })) };
  }) };
}
