import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEditorStore } from "./editor.store";
import { EditorSnapshot } from "./editor.prototype";
import { createScenarioDatabase } from "@/iagro/use-cases/canvas/data/createScenarioDatabase";
import type { SceneObject } from "@/iagro/use-cases/canvas/data/scenarioSchema";
import { scenarioRepository } from "./editor.repository";
import { lanternPostOptions, pathLanternPlacements } from "@/iagro/use-cases/canvas/scene/config/pathLanterns";
import { DEFAULT_LOADING } from "@/iagro/use-cases/canvas/core/loadingPolicy";
import { databaseSchema } from "@/iagro/use-cases/canvas/data/scenarioSchema";

const cube = (patch: Partial<SceneObject> = {}): SceneObject => ({ id: "cube-a", object: "cube", position: [0, 0, 0], rotation: 0, size: 1, free: false, ...patch });
let store: ReturnType<typeof createEditorStore>;
beforeEach(() => {
   vi.restoreAllMocks();
   store = createEditorStore();
   store.setState({ db: createScenarioDatabase(), scenarioId: "testing", ready: true });
});
const object = () => store.getState().db.scenarios.find((s) => s.id === "testing")!.objects[0];

describe("editor slices and prototype history", () => {
   it("shares camera scan dimensions with existing and future cameras and restores them through history", async () => {
      const scene = () => store.getState().db.scenarios.find(scene => scene.id === "testing")!;
      const first = cube({ id: "camera-a", object: "sensor-camera", cameraScanAngle: 60, cameraScanThickness: .01 });
      const second = cube({ id: "camera-b", object: "sensor-camera", cameraScanAngle: 30, cameraScanThickness: .004, cameraScanColor: "#ffffff" });
      store.getState().patchScenario({ objects: [first, second, cube()] });
      store.getState().select(first.id);
      store.getState().patchSelected({ cameraScanAngle: 72 });
      expect(scene().objects.slice(0, 2).map(camera => [camera.cameraScanAngle, camera.cameraScanThickness])).toEqual([[72, .01], [72, .01]]);
      store.getState().patchSelected({ cameraScanThickness: .018 });
      expect(scene().defaults?.["sensor-camera"]).toMatchObject({ cameraScanAngle: 72, cameraScanThickness: .018 });
      expect(scene().objects[1].cameraScanColor).toBe("#ffffff");
      expect(scene().objects[2]).toEqual(cube());
      store.getState().undo();
      expect(scene().objects[1].cameraScanThickness).toBe(.01);
      store.getState().undo();
      expect(scene().objects.slice(0, 2)).toEqual([first, second]);
      store.getState().redo(); store.getState().redo();
      const save = vi.spyOn(scenarioRepository, "save").mockResolvedValue(undefined);
      await store.getState().save();
      const saved = databaseSchema.parse(save.mock.calls[0][0]).scenarios.find(scene => scene.id === "testing")!;
      expect(saved.defaults?.["sensor-camera"]).toMatchObject({ cameraScanAngle: 72, cameraScanThickness: .018 });
   });
   it("persists loading controls and preserves opt-outs through undo, redo and reload", async () => {
      const settings = { ...DEFAULT_LOADING, platformTile: "stone" as const, ambientLightColor: "#4455ff", keyLightColor: "#aabbff", fillLightColor: "#667788", rimLightColor: "#ff99cc", enabled: false, points: false, color: "#ff00cc", secondaryColor: "#e879f9", cardOpacity: 0, cardGridSize: 180, cardGridLineWidth: 2.5, cardGridColor: "#667788", maxPoints: 0, pointSize: 3, revealSeconds: 1.5, targetSeconds: 0,
         stages: { terrain: true, structures: false, equipment: true, environment: false, entities: true, atmosphere: false } };
      const scene = () => store.getState().db.scenarios.find(scene => scene.id === "testing")!;
      const original = scene().loading;
      expect(store.getState().patchScenario({ loading: settings })).toBe(true);
      store.getState().undo(); expect(scene().loading).toEqual(original);
      store.getState().redo(); expect(scene().loading).toEqual(settings);
      const save = vi.spyOn(scenarioRepository, "save").mockResolvedValue(undefined);
      await store.getState().save();
      const database = databaseSchema.parse(save.mock.calls[0][0]);
      vi.spyOn(scenarioRepository, "load").mockResolvedValue(database);
      const reloaded = createEditorStore(); await reloaded.getState().load();
      expect(reloaded.getState().db.scenarios.find(scene => scene.id === "testing")!.loading).toEqual(settings);
   });
   it("preserves independent visual finishes, including zero, through history and save", async () => {
      const settings = { effects: { enabled: true, intensity: 0.6, grain: 0, smoothing: 1 }, groundDust: 0,
         particles: { enabled: false, amount: 0.45, wind: 0.35 } };
      expect(store.getState().patchScenario({ atmosphere: settings })).toBe(true);
      const scene = () => store.getState().db.scenarios.find(s => s.id === "testing")!;
      store.getState().patchScenario({ atmosphere: { ...settings, groundDust: 0.7 } });
      store.getState().undo();
      expect(scene().atmosphere).toEqual(settings);
      store.getState().redo();
      const save = vi.spyOn(scenarioRepository, "save").mockResolvedValue(undefined);
      await store.getState().save();
      const saved = databaseSchema.parse(save.mock.calls[0][0]).scenarios.find(s => s.id === "testing")!;
      expect(saved.atmosphere).toEqual({ ...settings, groundDust: 0.7 });
      expect(databaseSchema.safeParse({ ...save.mock.calls[0][0], scenarios: save.mock.calls[0][0].scenarios.map(s =>
         s.id === "testing" ? { ...s, atmosphere: { ...settings, groundDust: 1.1 } } : s) }).success).toBe(false);
   });

   it("upgrades legacy lamps once and preserves independent edits through save and reload", async () => {
      const database = createScenarioDatabase();
      const scene = database.scenarios.find(scene => scene.id === "testing")!;
      const fence = cube({ id: "lamp-fence", object: "enclosure", variant: "metal-fence", position: [0, 0, 0] });
      scene.objects = [fence];
      scene.lanterns = [{ fenceId: fence.id, end: 1 }];
      const upgraded = databaseSchema.parse(database);
      const lamp = upgraded.scenarios.find(scene => scene.id === "testing")!.objects.find(object => object.object === "path-lantern")!;
      expect(lamp.position).toEqual([0.75, 0.69, 0]);
      expect(databaseSchema.parse(upgraded)).toEqual(upgraded);
      store.setState({ db: upgraded });
      store.getState().select(lamp.id);
      expect(store.getState().catalogType).toBe("path-lantern");
      expect(store.getState().layer).toBe("structures");
      store.getState().patchSelected({ size: 1.25, lightIntensity: 0.4, position: [0.9, 1.2, 0.1] });
      const edited = store.getState().db.scenarios.find(scene => scene.id === "testing")!.objects.find(object => object.id === lamp.id)!;
      expect(edited).toMatchObject({ size: 1.25, lightIntensity: 0.4, position: [0.9, 1.2, 0.1] });
      store.getState().undo();
      expect(store.getState().db.scenarios.find(scene => scene.id === "testing")!.objects).toContainEqual(lamp);
      store.getState().redo();
      const save = vi.spyOn(scenarioRepository, "save").mockResolvedValue(undefined);
      await store.getState().save();
      const reloaded = databaseSchema.parse(save.mock.calls[0][0]);
      expect(reloaded.scenarios.find(scene => scene.id === "testing")!.objects).toContainEqual(edited);
      store.getState().select(lamp.id);
      store.getState().remove();
      expect(databaseSchema.parse(store.getState().db).scenarios.find(scene => scene.id === "testing")!.objects).not.toContainEqual(edited);
   });

   it("keeps manual lamps and the shared dimmer through undo, redo and saving", async () => {
      const scene = () => store.getState().db.scenarios.find(s => s.id === "testing")!;
      const fence = cube({ id: "custom-fence", object: "enclosure", variant: "metal-fence", position: [3, 2, 6], rotation: 90, size: 2 });
      store.getState().patchScenario({ objects: [fence] });
      const anchors = [{ fenceId: fence.id, end: -1 as const }];
      expect(store.getState().patchScenario({ lanterns: anchors, lighting: { ambient: 1, sun: 1, color: "#ffffff", shadows: true, lanternIntensity: 0 } })).toBe(true);
      const placed = pathLanternPlacements(scene().objects, scene().lanterns);
      expect(placed).toHaveLength(1);
      expect(placed[0].position[1]).toBeCloseTo(3.38);
      expect(placed[0].position[2]).toBeCloseTo(7.5);
      expect(lanternPostOptions(scene().objects, anchors)).toHaveLength(2);
      expect(pathLanternPlacements([fence], [...anchors, ...anchors])).toHaveLength(1);
      expect(pathLanternPlacements([], anchors)).toEqual([]);
      store.getState().patchScenario({ lanterns: [] });
      expect(pathLanternPlacements(scene().objects, scene().lanterns)).toEqual([]);
      store.getState().undo(); expect(scene().lanterns).toEqual(anchors);
      store.getState().redo(); expect(scene().lanterns).toEqual([]);
      const save = vi.spyOn(scenarioRepository, "save").mockResolvedValue(undefined);
      await store.getState().save();
      const saved = save.mock.calls[0][0].scenarios.find(s => s.id === "testing")!;
      expect(saved.lanterns).toEqual([]);
      expect(saved.lighting.lanternIntensity).toBe(0);
      store.getState().set({ mode: "global", lanternEdit: true });
      store.getState().set({ mode: "placement" }); expect(store.getState().lanternEdit).toBe(false);
      store.getState().set({ lanternEdit: true });
      store.getState().selectScenario("main-3"); expect(store.getState().lanternEdit).toBe(false);
   });
   it("persists a selected paint texture and restores automatic mixing through undo", async () => {
      const scene = () => store.getState().db.scenarios.find(s => s.id === "testing")!;
      store.getState().set({ terrainTool: "paint", terrainPreset: "paint", terrainType: "stone", terrainTextureVariant: 6 });
      store.getState().applyTerrain(["0,0", "1,0"]);
      expect(scene().terrainCells?.["0,0"]).toMatchObject({ type: "stone", textureVariant: 6 });
      expect(scene().terrainCells?.["1,0"]).toMatchObject({ type: "stone", textureVariant: 6 });
      const save = vi.spyOn(scenarioRepository, "save").mockResolvedValue(undefined);
      await store.getState().save();
      expect(save.mock.calls[0][0].scenarios.find(s => s.id === "testing")?.terrainCells?.["0,0"].textureVariant).toBe(6);
      store.getState().set({ terrainTextureVariant: undefined });
      store.getState().applyTerrain(["0,0"]);
      expect(scene().terrainCells?.["0,0"].textureVariant).toBeUndefined();
      store.getState().undo();
      expect(scene().terrainCells?.["0,0"].textureVariant).toBe(6);
      store.getState().redo();
      expect(scene().terrainCells?.["0,0"].textureVariant).toBeUndefined();
   });
   it("preserves empty litter masks, independent amounts and painted zones through history and persistence", async () => {
      const scene = () => store.getState().db.scenarios.find(s => s.id === "testing")!;
      const settings = { straw: 0.6, feathers: 0.15, zones: { "0,0": true, "1,0": true } };
      expect(store.getState().patchScenario({ penLitter: settings })).toBe(true);
      expect(store.getState().patchScenario({ penLitter: { ...settings, zones: {} } })).toBe(true);
      expect(scene().penLitter?.zones).toEqual({});
      store.getState().undo(); expect(scene().penLitter).toEqual(settings);
      store.getState().redo(); expect(scene().penLitter).toEqual({ ...settings, zones: {} });
      const save = vi.spyOn(scenarioRepository, "save").mockResolvedValue(undefined);
      await store.getState().save();
      expect(save).toHaveBeenCalledWith(store.getState().db);
      store.getState().set({ litterPaint: "paint" });
      store.getState().selectScenario("main-3");
      expect(store.getState().litterPaint).toBe("off");
   });
   it("starts on the real scenario and enables editing only through the Vite flag", () => {
      vi.stubEnv("VITE_CANVAS_START_EDITING", undefined);
      expect(createEditorStore().getState().editing).toBe(false);
      expect(createEditorStore().getState().scenarioId).toBe("main-3");
      vi.stubEnv("VITE_CANVAS_START_EDITING", "false");
      expect(createEditorStore().getState().editing).toBe(false);
      vi.stubEnv("VITE_CANVAS_START_EDITING", "true");
      expect(createEditorStore().getState().editing).toBe(true);
      vi.unstubAllEnvs();
   });
   it("selects terrain without editing and applies a group as one undo step", () => {
      const before = structuredClone(store.getState().db);
      store.getState().set({ mode: "terrain", terrainTool: "select", selectedTerrain: ["0,0", "1,0"] });
      store.getState().applyTerrain(store.getState().selectedTerrain);
      expect(store.getState().db).toEqual(before); expect(store.getState().past).toHaveLength(0);
      store.getState().set({ terrainTool: "raise" });
      store.getState().applyTerrain(store.getState().selectedTerrain);
      const cells = store.getState().db.scenarios.find(s => s.id === "testing")!.terrainCells!;
      expect(cells["0,0"].height).toBe(0.5); expect(cells["1,0"].height).toBe(0.5);
      expect(store.getState().past).toHaveLength(1);
      store.getState().undo(); expect(store.getState().db).toEqual(before);
      store.getState().set({ selectedTerrain: ["0,0"] });
      store.getState().selectScenario("main-3"); expect(store.getState().selectedTerrain).toEqual([]);
   });
   it("inserts a random lake with one reversible edit", () => {
      const before = structuredClone(store.getState().db);
      store.getState().set({ mode: "terrain", terrainTool: "lake", lakeRadius: 2 });
      store.getState().applyTerrain(["0,0"]);
      const cells = store.getState().db.scenarios.find(s => s.id === "testing")!.terrainCells!;
      expect(cells["0,0"].waterLevel).toBeDefined(); expect(store.getState().past).toHaveLength(1);
      store.getState().undo(); expect(store.getState().db).toEqual(before);
   });
   it("clones prototypes without sharing mutable placements", () => {
      const db = createScenarioDatabase();
      const snapshot = new EditorSnapshot(db, "main-1"), clone = snapshot.clone();
      db.scenarios[0].objects[0].position[0] = 999;
      const restored = clone.restore(); restored.scenarios[0].objects[0].position[0] = 888;
      expect(snapshot.restore().scenarios[0].objects[0].position[0]).not.toBe(999);
      expect(clone.restore().scenarios[0].objects[0].position[0]).not.toBe(888);
      expect(clone).not.toBe(snapshot);
   });
   it("undoes and redoes creation, movement, rotation and removal", () => {
      const state = () => store.getState();
      state().commit(cube()); state().moveSelected(3, 0); state().rotateSelected(); state().remove();
      expect(state().past).toHaveLength(4);
      state().undo(); expect(object().rotation).toBe(45);
      state().undo(); expect(object().rotation).toBe(0);
      state().undo(); expect(object().position).toEqual([0, 0, 0]);
      state().undo(); expect(object()).toBeUndefined();
      state().redo(); state().redo(); state().redo(); state().redo();
      expect(object()).toBeUndefined(); expect(state().past).toHaveLength(4);
   });
   it("rotates objects in eight exact steps and structures in four", () => {
      store.getState().commit(cube({ free: true }));
      for (let step = 1; step <= 8; step++) {
         store.getState().rotateSelected(); expect(object().rotation).toBe((step * 45) % 360);
      }
      store.getState().rotateSelected(-1); expect(object().rotation).toBe(315);
      store.getState().selectScenario("main-3");
      const fence = cube({ id: "fence-a", object: "enclosure", variant: "fence", position: [0.75, 0, 0.75] });
      store.getState().commit(fence);
      store.getState().rotateSelected();
      expect(store.getState().db.scenarios[1].objects.find(o => o.id === "fence-a")?.rotation).toBe(90);
      expect(store.getState().commit({ ...fence, rotation: 45 })).toBe(false);
   });
   it("clears selection and canceled drafts without changing history", () => {
      store.getState().commit(cube());
      store.getState().set({ draft: cube({ position: [3, 0, 0] }), dragging: true });
      store.getState().clearSelection();
      expect(store.getState().selectedId).toBeNull(); expect(store.getState().draft).toBeNull();
      expect(store.getState().dragging).toBe(false); expect(object().position).toEqual([0, 0, 0]);
      expect(store.getState().past).toHaveLength(1);
      store.getState().select("cube-a"); store.getState().selectScenario("testing");
      expect(store.getState().selectedId).toBeNull();
   });
   it("branches history after undo and excludes blocked/no-op edits", () => {
      store.getState().commit(cube()); store.getState().moveSelected(3, 0);
      store.getState().undo(); store.getState().select("cube-a"); store.getState().rotateSelected();
      expect(store.getState().future).toHaveLength(0);
      const count = store.getState().past.length;
      expect(store.getState().commit(cube({ id: "blocked", position: [100, 0, 0] }))).toBe(false);
      store.getState().commit(object());
      expect(store.getState().past).toHaveLength(count);
   });
   it("restores the correct scenario when undo crosses scenes", () => {
      store.getState().commit(cube());
      store.getState().selectScenario("main-3"); store.getState().commit(cube({ id: "other" }));
      store.getState().undo(); expect(store.getState().scenarioId).toBe("main-3");
      store.getState().undo(); expect(store.getState().scenarioId).toBe("testing");
      expect(object()).toBeUndefined();
   });
   it("saves replayed revisions and includes backup restoration in history", async () => {
      const save = vi.spyOn(scenarioRepository, "save").mockResolvedValue(undefined);
      vi.spyOn(scenarioRepository, "restore").mockResolvedValue(createScenarioDatabase());
      vi.spyOn(scenarioRepository, "listBackups").mockResolvedValue([]);
      store.getState().commit(cube()); await store.getState().save();
      await store.getState().restore("backup.json"); expect(object()).toBeUndefined();
      store.getState().undo(); expect(object().id).toBe("cube-a");
      await store.getState().save();
      expect(save).toHaveBeenCalledTimes(2);
      expect(store.getState().revision).toBe(store.getState().savedRevision);
   });
});


describe("editor terrain, defaults and replacement", () => {
   it("changes the size base while preserving multipliers, other defaults and undo history", () => {
      store.getState().commit(cube({ free: true }));
      store.getState().commit(cube({ id: "cube-b", size: 1.5, position: [4, 0, 0], free: true }));
      store.getState().commit(cube({ id: "bird", object: "chicken", size: 0.75, free: true }));
      store.getState().patchScenario({ defaults: { cube: { size: 1, animation: "idle" } } });
      store.getState().select("cube-a");
      const revision = store.getState().revision;
      expect(store.getState().setSizeBase("cube", 1.5)).toBe(true);
      const scene = () => store.getState().db.scenarios.find((s) => s.id === "testing")!;
      expect(scene().defaults.cube).toMatchObject({ sizeBase: 1.5, size: 1.5, animation: "idle" });
      expect(scene().objects.map((o) => o.size)).toEqual([1.5, 2.25, 0.75]);
      expect(store.getState().selectedId).toBe("cube-a");
      expect(store.getState().revision).toBe(revision + 1);
      store.getState().undo();
      expect(scene().objects.map((o) => o.size)).toEqual([1, 1.5, 0.75]);
      expect(scene().defaults.cube.sizeBase).toBeUndefined();
      store.getState().redo();
      expect(scene().defaults.cube.sizeBase).toBe(1.5);
      expect(store.getState().setSizeBase("cube", 1)).toBe(true);
      expect(scene().objects.map((o) => o.size)).toEqual([1, 1.5, 0.75]);
   });
   it("rejects size base changes atomically when a model exceeds the allowed size", () => {
      store.getState().commit(cube({ size: 2, free: true }));
      const database = store.getState().db, revision = store.getState().revision;
      expect(store.getState().setSizeBase("cube", 2)).toBe(false);
      expect(store.getState().db).toBe(database);
      expect(store.getState().revision).toBe(revision);
   });
   it("retains and rescales an uncommitted placement when changing the size base", () => {
      store.getState().set({ draft: cube({ free: true }) });
      expect(store.getState().setSizeBase("cube", 1.5)).toBe(true);
      expect(store.getState().draft?.size).toBe(1.5);
      expect(store.getState().db.scenarios.find((s) => s.id === "testing")!.defaults.cube.size).toBe(1.5);
   });
   it("keeps at most 200 snapshots across undo and redo", () => {
      for (let i = 0; i < 230; i++) store.getState().patchScenario({ hour: i % 24 });
      expect(store.getState().past).toHaveLength(200);
      for (let i = 0; i < 150; i++) store.getState().undo();
      expect(store.getState().past.length + store.getState().future.length).toBe(200);
      for (let i = 0; i < 150; i++) store.getState().redo();
      expect(store.getState().past).toHaveLength(200);
   });
   it("undoes terrain and lighting together and retains them through serialization", () => {
      store.getState().patchScenario({ terrainCells: { "0,0": { type: "stone", height: 2 } }, relief: "ridges", gap: 0.05,
         lighting: { ambient: 2, sun: 0.5, color: "#ffffff", shadows: false } });
      const scene = () => store.getState().db.scenarios.find((s) => s.id === "testing")!;
      expect(scene().terrainCells?.["0,0"].height).toBe(2);
      store.getState().undo(); expect(scene().terrainCells).toBeUndefined();
      store.getState().redo(); expect(scene().lighting?.ambient).toBe(2);
      expect(JSON.parse(JSON.stringify(scene())).terrainCells["0,0"].type).toBe("stone");
      const revision = store.getState().revision;
      expect(store.getState().patchScenario({ stones: 5 })).toBe(false);
      expect(store.getState().revision).toBe(revision);
   });
   it("replaces the selected object retaining its identity and position and can undo it", () => {
      store.getState().commit(cube({ free: true }));
      expect(store.getState().replaceSelected("chicken", "white")).toBe(true);
      expect(object()).toMatchObject({ id: "cube-a", object: "chicken", variant: "white", position: [0, 0, 0] });
      store.getState().undo(); expect(object().object).toBe("cube");
      store.getState().redo(); expect(object().object).toBe("chicken");
   });
   it("applies defaults to a whole type as one reversible change", () => {
      store.getState().commit(cube({ free: true }));
      store.getState().commit(cube({ id: "cube-b", position: [4, 0, 0], free: true }));
      store.getState().patchScenario({ defaults: { cube: { size: 1.5, animation: "idle" } } });
      expect(store.getState().applyDefaults("cube")).toBe(true);
      expect(object().size).toBe(1.5);
      store.getState().undo(); expect(object().size).toBe(1);
      store.getState().select("cube-a");
      store.getState().patchScenario({ defaults: { chicken: { size: 0.75, animation: "peck" } } });
      store.getState().replaceSelected("chicken", "brown");
      expect(object()).toMatchObject({ size: 0.75, animation: "peck" });
   });
   it("allows global scaling into neighboring objects as one undoable change", () => {
      store.getState().commit(cube()); store.getState().commit(cube({ id: "neighbor", position: [1.5, 0, 0] }));
      store.getState().select("cube-a");
      store.getState().patchScenario({ defaults: { cube: { size: 3, animation: "idle" } } });
      const revision = store.getState().revision;
      expect(store.getState().applyDefaults("cube")).toBe(true);
      expect(object().size).toBe(3); expect(store.getState().revision).toBe(revision + 1);
      store.getState().undo(); expect(object().size).toBe(1);
   });
   it("commits grid-aligned objects at the same position and retains free movement", () => {
      expect(store.getState().commit(cube())).toBe(true);
      expect(store.getState().commit(cube({ id: "overlap" }))).toBe(true);
      store.getState().select("cube-a");
      store.getState().patchSelected({ free: true, position: [0.23, 1, 0.47] });
      expect(object().position).toEqual([0.23, 1, 0.47]);
      expect(object().free).toBe(true);
   });
   it("focuses only the current selection, follows selection changes and disables on deselection", () => {
      const initialRevision = store.getState().cameraRevision;
      store.getState().focusSelected();
      expect(store.getState().cameraRevision).toBe(initialRevision);
      expect(store.getState().focusId).toBeNull();
      store.getState().commit(cube());
      store.getState().commit(cube({ id: "cube-b", position: [3, 0, 0] }));
      store.getState().select("cube-a"); store.getState().focusSelected();
      expect(store.getState().focusId).toBe("cube-a");
      const focusedRevision = store.getState().cameraRevision;
      store.getState().select("cube-b");
      expect(store.getState().focusId).toBe("cube-b");
      expect(store.getState().cameraRevision).toBe(focusedRevision + 1);
      store.getState().clearSelection();
      expect(store.getState().focusId).toBeNull();
      const clearedRevision = store.getState().cameraRevision;
      store.getState().focusSelected();
      expect(store.getState().cameraRevision).toBe(clearedRevision);
   });
});
