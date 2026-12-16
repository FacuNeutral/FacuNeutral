import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer, type Server } from "node:http";
import type { Connect } from "vite";
import { loadConfigFromFile } from "vite";
import scenarioControlsPlugin from "./vite-plugin-scenario-controls";
import defaults from "./src/application/canvas/data/scneraies.json";
import { applyScenarioControls, controlsDatabaseSchema } from "./src/application/canvas/data/scenarioControls";
import { scenarioSchema } from "./src/application/canvas/data/scenarioSchema";

let server: Server, root: string, base: string, file: string;
beforeAll(async () => {
   root = await mkdtemp(path.join(tmpdir(), "poultry-controls-"));
   file = path.join(root, "scneraies.json");
   await writeFile(file, JSON.stringify(defaults));
   const plugin = scenarioControlsPlugin(file);
   const configure = plugin.configureServer as (server: { middlewares: { use: (handler: Connect.NextHandleFunction) => void } }) => void;
   configure({ middlewares: { use: handler => {
      server = createServer((req, res) => handler(req, res, () => { res.statusCode = 404; res.end(); }));
   } } });
   await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
   base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/scneraies`;
});
afterAll(async () => {
   await new Promise<void>(resolve => server.close(() => resolve()));
   await rm(root, { recursive: true, force: true });
});

describe("scenario control profiles", () => {
   it("keeps saved controls outside Vite config dependencies so selections do not restart the server", async () => {
      const config = await loadConfigFromFile({ command: "serve", mode: "development" }, path.resolve(import.meta.dirname, "vite.config.ts"));
      expect(config).not.toBeNull();
      expect(config!.dependencies.map(file => path.resolve(file))).not.toContain(
         path.resolve(import.meta.dirname, "src/application/canvas/data/scneraies.json"),
      );
   });
   it("adds a daytime air-quality profile to older databases without changing saved profiles", () => {
      const legacy = structuredClone(defaults);
      delete legacy.profiles["air-quality"];
      const parsed = controlsDatabaseSchema.parse(legacy);
      expect(parsed.profiles["air-quality"]).toMatchObject({ hour: 12, weather: "clear", portraitTint: "day" });
      expect(parsed.profiles.supplies).toEqual(defaults.profiles.supplies);
   });
   it("persists independent profiles and the last selection in the physical JSON", async () => {
      const database = controlsDatabaseSchema.parse(defaults);
      database.selected = "storm";
      database.profiles.storm.hour = 3.25;
      database.profiles.storm.portraitCharacter = "farmer-rain";
      database.profiles.storm.portraitAnimation = "none";
      database.profiles.storm.portraitEvent = "hail";
      database.profiles.entities.infrared = "result";
      const response = await fetch(base, { method: "PUT", body: JSON.stringify(database) });
      expect(response.ok).toBe(true);
      expect(await (await fetch(base)).json()).toEqual(database);
      expect(JSON.parse(await readFile(file, "utf8"))).toEqual(database);
      expect(database.profiles.general).toEqual(defaults.profiles.general);
   });
   it("migrates older profiles and validates portrait events before saving", () => {
      const legacy = JSON.parse(JSON.stringify(defaults));
      for (const profile of Object.values(legacy.profiles) as Record<string, unknown>[]) {
         delete profile.portraitCharacter;
         delete profile.portraitAnimation;
         delete profile.portraitEvent;
      }
      const parsed = controlsDatabaseSchema.parse(legacy);
      expect(parsed.profiles.storm).toMatchObject({ portraitCharacter: "farmer", portraitAnimation: "cycle", portraitEvent: "none" });
      expect(controlsDatabaseSchema.safeParse({ ...parsed, profiles: { ...parsed.profiles,
         storm: { ...parsed.profiles.storm, portraitEvent: "invalid" } } }).success).toBe(false);
   });
   it("rejects malformed, incomplete and foreign-origin writes without losing saved data", async () => {
      const saved = await readFile(file, "utf8");
      for (const invalid of [{}, { ...defaults, profiles: { general: defaults.profiles.general } },
         { ...defaults, profiles: { ...defaults.profiles, storm: { ...defaults.profiles.storm, hour: 99 } } }]) {
         expect((await fetch(base, { method: "PUT", body: JSON.stringify(invalid) })).status).toBe(400);
      }
      expect((await fetch(base, { method: "PUT", headers: { Origin: "https://example.com" }, body: JSON.stringify(defaults) })).status).toBe(403);
      expect(await readFile(file, "utf8")).toBe(saved);
   });
   it("applies event profiles without mutating authored geometry and defaults production to General", () => {
      const scene = scenarioSchema.parse({ id: "main-3", name: "Farm", hour: 8, ground: "grass", tiles: 10,
         objects: [{ id: "camera", object: "sensor-camera", position: [0, 0, 0], rotation: 0, size: 1, free: false }] });
      const original = structuredClone(scene);
      const database = controlsDatabaseSchema.parse(defaults);
      database.selected = "entities";
      database.profiles.entities.hour = 21;
      database.profiles.entities.infrared = "scanning";
      database.profiles.entities.cameraMotion = false;
      const result = applyScenarioControls(scene, database, "entities");
      expect(result.hour).toBe(21);
      expect(result.atmosphere?.infrared?.mode).toBe("scanning");
      expect(result.objects[0].cameraMotion).toBe(false);
      expect(scene).toEqual(original);
      expect(applyScenarioControls(scene, database).hour).toBe(database.profiles.general.hour);
   });
});
