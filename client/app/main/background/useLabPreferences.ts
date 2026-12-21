import { useEffect, useState } from "react";
import { subjects } from "./poses";
import { z } from "zod";
import type { Settings } from "./particles";


export const defaults: Settings = {
   original: false, binary: true, animateBits: false, tint: "#fff1d7",
   size: 1.2, density: 100, yaw: 0, pitch: 0,
};

export const originalGreen = "#00a050";

const lens = z.object({
   enabled: z.boolean().default(true),
   floatingParticles: z.boolean().default(false),
   radiusPx: z.number().min(19).max(252).default(95),
   lensVersion: z.literal(3).default(3),
   reachPercent: z.number().min(10).max(120).default(85),
   palette: z.boolean().default(true),
   feather: z.number().min(0).max(60).default(24),
   pattern: z.enum(["model", "binary", "dots"]).default("model"),
   color: z.string().regex(/^#[a-f\d]{6}$/i).default("#ffffff"),
   attraction: z.number().min(0).max(100).default(75),
   density: z.number().min(0).max(100).default(55),
   wave: z.number().min(0).max(100).default(55),
});

const storageKey = "portfolio:background-lab:v1";
const preferences = z.object({
   lens: lens.default(lens.parse({})),
   mode: z.enum(["preview", "testing", "isolated"]),
   subject: z.enum(Object.keys(subjects) as (keyof typeof subjects)[]).catch("front"),
   showCopy: z.boolean().default(false),
   showBack: z.boolean().default(true),
   intro: z.enum(["none", "draw", "fusion"]).default("none"),
   introSeconds: z.number().min(.5).max(5).default(1),
   accentTint: z.string().regex(/^#[a-f\d]{6}$/i).default(originalGreen),
   dotColor: z.string().regex(/^#[a-f\d]{6}$/i).default("#ffffff"),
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
