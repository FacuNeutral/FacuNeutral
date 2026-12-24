import { useEffect, useState } from "react";
import { subjects } from "./poses";
import { z } from "zod";
import type { Settings } from "./particles";


export const defaults: Settings = {
   original: false, binary: true, animateBits: false, tint: "#fff1d7",
   size: 1.2, density: 100, yaw: 0, pitch: 0,
};

export const originalGreen = "#00a050";
const softWhite = "#f2f2ef";

const scenery = z.object({
   cardBinary: z.boolean().default(false),
   lean: z.number().min(-10).max(40).default(7),
   size: z.number().min(7).max(20).default(9),
   density: z.number().min(10).max(100).default(100),
   speed: z.number().min(0).max(3).default(1),
   saturation: z.number().min(0).max(200).default(100),
   opacity: z.number().min(0).max(100).default(100),
   animateBits: z.boolean().default(false),
});
export const sceneryDefaults = scenery.parse({});
export type Scenery = z.infer<typeof scenery>;

const lens = z.object({
   enabled: z.boolean().default(true),
   radiusPx: z.number().min(19).max(252).default(95),
   lensVersion: z.literal(3).default(3),
   feather: z.number().min(0).max(60).default(24),
   wave: z.number().min(0).max(100).default(55),
});

const storageKey = "portfolio:background-lab:v1";
const preferences = z.object({
   cardMode: z.enum(["video", "render"]).catch("video"),
   scenery: scenery.default(sceneryDefaults),
   lens: lens.default(lens.parse({})),
   mode: z.enum(["preview", "testing", "isolated"]),
   subject: z.enum(Object.keys(subjects) as (keyof typeof subjects)[]).catch("front"),
   showCopy: z.boolean().default(false),
   showBack: z.boolean().default(true),
   intro: z.enum(["none", "draw", "fusion"]).default("draw"),
   introVersion: z.literal(2).default(2),
   introSeconds: z.number().min(.5).max(5).default(1),
   accentTint: z.string().regex(/^#[a-f\d]{6}$/i).default(originalGreen),
   dotColor: z.string().regex(/^#[a-f\d]{6}$/i).default(softWhite),
   dotColorVersion: z.literal(2).default(2),
   glitch: z.boolean().default(true),
   glitchSeconds: z.number().int().min(2).max(15).default(6),
   hash: z.string(),
   open: z.boolean(),
   progress: z.number().min(0).max(1),
   settings: z.object({
      original: z.boolean(),
      binary: z.boolean(),
      animateBits: z.boolean().default(defaults.animateBits),
      tint: z.string().regex(/^#[a-f\d]{6}$/i),
      size: z.number().min(.6).max(1.6),
      density: z.number().min(1).max(100).default(defaults.density),
      yaw: z.number(),
      pitch: z.number().default(0),
   }),
});

export type Preferences = z.infer<typeof preferences>;

function restore(hash: string): Preferences {
   try {
      const raw = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
      // Migrate the old white and green dots once, keeping later color choices.
      if (!raw.dotColorVersion && raw.dotColor) {
         const rgb = parseInt(raw.dotColor.slice(1), 16);
         const green = (rgb >> 8) & 255;
         if (rgb === 0xffffff || (green > (rgb >> 16) && green > (rgb & 255))) raw.dotColor = softWhite;
      }
      // Enable the new pencil sequence once for covers using the old static default.
      if (!raw.introVersion && raw.intro === "none" && raw.subject === "all" && raw.showCopy) raw.intro = "draw";
      // Expand saved radii once when migrating from the original cursor.
      if (raw.lens && raw.lens.lensVersion == null) {
         const radius = raw.lens.radiusPx ?? raw.lens.radius ?? 90;
         raw.lens.radiusPx = Math.round(1.4 * (raw.lens.reachPx == null ? Math.max(90, radius) : radius));
      }
      if (raw.lens && raw.lens.lensVersion !== 3) {
         raw.lens.radiusPx = Math.max(19, Math.round((raw.lens.radiusPx ?? 126) * .75));
         raw.lens.lensVersion = 3;
      }
      const saved = preferences.parse({ ...raw, mode: raw.mode ?? (raw.testing ? "testing" : "preview") });
      // Explicit section links should still reveal the portfolio underneath.
      return { ...saved, hash, mode: saved.hash === hash ? saved.mode : "preview" };
   } catch {
      return preferences.parse({ mode: "preview", subject: "front", hash, open: false, progress: 0, settings: defaults });
   }
}

export function useLabPreferences(hash: string) {
   const [state, setState] = useState(() => restore(hash));

   useEffect(() => {
      try {
         localStorage.setItem(storageKey, JSON.stringify(state));
      } catch {
         // Keep the controls usable when browser storage is unavailable.
      }
   }, [state]);

   function change(patch: Partial<Preferences>) {
      setState(current => ({ ...current, ...patch }));
   }

   return { state, change };
}
