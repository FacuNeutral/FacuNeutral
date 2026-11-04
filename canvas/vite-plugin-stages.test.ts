import { afterAll, beforeAll, expect, it } from "vitest";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer, type Server } from "node:http";
import type { Connect } from "vite";
import stagesPlugin from "./vite-plugin-stages";
import stages from "./src/application/canvas/data/stages.json";
import profiles from "./src/application/canvas/data/entity-profiles.json";
import { advanceStage, useStages } from "./src/application/canvas/state/stagesStore";
import { stageSchema } from "./src/application/canvas/data/stageSchema";

let server: Server, root: string, base: string;
beforeAll(async () => {
   root = await mkdtemp(path.join(tmpdir(), "poultry-stages-"));
   await writeFile(path.join(root, "stages.json"), JSON.stringify(stages));
   await writeFile(path.join(root, "entity-profiles.json"), JSON.stringify(profiles));
   const plugin = stagesPlugin(root);
   const configure = plugin.configureServer as (server: { middlewares: { use: (handler: Connect.NextHandleFunction) => void } }) => void;
   configure({ middlewares: { use: handler => { server = createServer((req, res) => handler(req, res, () => { res.statusCode = 404; res.end(); })); } } });
   await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
   base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(async () => {
   await new Promise<void>(resolve => server.close(() => resolve()));
   await rm(root, { recursive: true, force: true });
});
it("persists stage overrides and profiles separately without filling inherited properties", async () => {
   const changed = structuredClone(stages);
   changed.scenarios.system[1].overrides = { fog: .25 };
   expect((await fetch(`${base}/api/stages`, { method: "PUT", body: JSON.stringify(changed) })).ok).toBe(true);
   const saved = JSON.parse(await readFile(path.join(root, "stages.json"), "utf8"));
   expect(saved.scenarios.system[1].overrides).toEqual({ fog: .25 });
   expect(saved.scenarios.system[0].overrides).toEqual({});
   const changedProfiles = structuredClone(profiles); changedProfiles.profiles.bird.speed = .7;
   expect((await fetch(`${base}/api/entity-profiles`, { method: "PUT", body: JSON.stringify(changedProfiles) })).ok).toBe(true);
   expect((await (await fetch(`${base}/api/entity-profiles`)).json()).profiles.bird.speed).toBe(.7);
   expect(JSON.parse(await readFile(path.join(root, "stages.json"), "utf8"))).toEqual(saved);
});
it("preserves files after invalid or foreign-origin writes and recovers its queue", async () => {
   const saved = await readFile(path.join(root, "stages.json"), "utf8");
   expect((await fetch(`${base}/api/stages`, { method: "PUT", body: "{}" })).status).toBe(400);
   expect((await fetch(`${base}/api/stages`, { method: "PUT", headers: { Origin: "https://foreign.invalid" }, body: JSON.stringify(stages) })).status).toBe(403);
   expect(await readFile(path.join(root, "stages.json"), "utf8")).toBe(saved);
   expect((await fetch(`${base}/api/stages`)).ok).toBe(true);
});

it("keeps duration-zero stages and edits from replaying events until explicitly restarted", () => {
   const before = useStages.getState();
   try {
      const database = structuredClone(before.database);
      const stage = database.scenarios.system[1];
      stage.duration = 0; stage.loop = true;
      stage.events = [{ kind: "entity", at: 600, target: "chicken", animation: "idle" }];
      expect(stageSchema.safeParse(stage).success).toBe(true);
      useStages.setState({ database, active: { scenario: "system", stage: stage.id }, elapsed: 0, cycle: 10, loaded: true, status: "saved", playing: true, save: async () => {} });
      advanceStage(121); advanceStage(121);
      expect(useStages.getState().elapsed).toBe(242);
      expect(useStages.getState().cycle).toBe(10);
      useStages.getState().patch("system", stage.id, { loop: false });
      useStages.getState().setProfiles(before.profiles);
      expect(useStages.getState().elapsed).toBe(242);
      expect(useStages.getState().cycle).toBe(10);
      database.scenarios.system[1] = { ...stage, duration: 10, loop: true, events: [] };
      useStages.setState({ database, elapsed: 0 });
      advanceStage(21);
      expect(useStages.getState().cycle).toBe(11);
      expect(useStages.getState().elapsed).toBe(1);
   } finally { useStages.setState(before); }
});
