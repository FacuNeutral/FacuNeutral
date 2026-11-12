// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Scenario } from "../data/scenarioSchema";
import { useGeometryScene } from "./useSceneOptimization";
afterEach(cleanup);

const scene: Scenario = { id: "main-3", name: "Farm", tiles: 8, hour: 12, ground: "grass", objects: [
   { id: "wall", object: "enclosure", variant: "wall", position: [0, 0, 0], rotation: 0, size: 1, free: false },
   { id: "bird", object: "chicken", position: [1, 0, 1], rotation: 0, size: 1, free: true },
] };

it("keeps terrain resident while profiles change and actors move or leave", () => {
   const { result, rerender } = renderHook(({ value }) => useGeometryScene(value), { initialProps: { value: scene } });
   const initial = result.current;
   rerender({ value: { ...scene, hour: 19, objects: scene.objects.map(object => ({ ...object, animation: "walk", position: object.object === "chicken" ? [3, 0, 3] : object.position })) } });
   expect(result.current).toBe(initial);
   rerender({ value: { ...scene, objects: scene.objects.slice(0, 1) } });
   expect(result.current).toBe(initial);
});

it("invalidates geometry for structural moves and terrain edits", () => {
   const { result, rerender } = renderHook(({ value }) => useGeometryScene(value), { initialProps: { value: scene } });
   rerender({ value: { ...scene, objects: scene.objects.map(object => ({ ...object, position: [2, 0, 2] })) } });
   expect(result.current).not.toBe(scene);
   const terrain = { ...scene, terrainCells: { "0,0": { height: 2 } } };
   rerender({ value: terrain });
   expect(result.current).toBe(terrain);
});
