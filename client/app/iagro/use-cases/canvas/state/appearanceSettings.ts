import { staticCanvas } from "../../staticCanvas";
import { z } from "zod";
import defaults from "../data/appearance-settings.json";

const tuning = z.object({ hue: z.number().min(-180).max(180), brightness: z.number().min(0.5).max(1.5),
   darkGreenLift: z.number().min(0).max(3).optional(), nightHue: z.number().min(-180).max(180).optional(),
   nightBrightness: z.number().min(0.5).max(1.5).optional(), nightDarkGreenLift: z.number().min(0).max(3).optional(),
   metalness: z.number().min(0).max(1).optional(), roughness: z.number().min(0).max(1).optional(),
   reflection: z.number().min(0).max(4).optional(), textureStrength: z.number().min(0).max(1).optional() });
export const appearanceSchema = z.object({ quality: z.enum(["low", "full"]),
   corralPaint: z.object({ walls: z.boolean(), roof: z.boolean(), floor: z.boolean() }),
   tunings: z.record(z.string(), tuning) });
export type AppearanceSettings = z.infer<typeof appearanceSchema>;
let settings = appearanceSchema.parse(defaults);
let pending = Promise.resolve();
export function getAppearanceSettings() { return settings; }
export async function loadAppearanceSettings() {
   if (staticCanvas) return;
   try {
      const response = await fetch("/api/canvas-appearance", { cache: "no-store" });
      if (!response.ok) throw new Error("Appearance settings unavailable");
      settings = appearanceSchema.parse(await response.json());
   } catch { /* Static builds use the bundled project settings. */ }
}
export function updateAppearanceSettings(patch: Partial<AppearanceSettings>) {
   settings = appearanceSchema.parse({ ...settings, ...patch });
   if (staticCanvas) return;
   const snapshot = settings;
   pending = pending.catch(() => {}).then(async () => {
      const response = await fetch("/api/canvas-appearance", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(snapshot) });
      if (!response.ok) throw new Error("Cannot save appearance settings");
   });
   void pending.catch(error => console.error(error));
}
