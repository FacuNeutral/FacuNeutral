import { useMemo } from "react";
import type { TerrainProps } from "../../scene/terrain/Terrain";
import type { Scenario, TerrainCell } from "../../data/scenarioSchema";
import DebugGround from "./DebugGround";
import { useCanvasDebug } from "./debugOptions";

/** Adapt standalone terrain previews to the same diagnostic surface as complete scenes. */
export default function DiagnosticTerrain({ waterOnly = false, ...props }: TerrainProps & { waterOnly?: boolean }) {
   const debug = useCanvasDebug();
   const { tiles, cellAt, includeCell, heightAt, tileType, relief = "flat", seed = 1 } = props;
   const scene = useMemo<Scenario>(() => {
      const cells: Record<string, TerrainCell> = {}, start = -Math.floor(tiles / 2);
      for (let z = start; z < start + tiles; z++) for (let x = start; x < start + tiles; x++) {
         const cell = cellAt?.(x, z);
         cells[`${x},${z}`] = { ...cell, ...(heightAt ? { height: heightAt(x, z) } : {}), type: tileType(x, z),
            present: cell?.present !== false && (!includeCell || includeCell(x, z)) };
      }
      return { id: "testing", name: "Diagnostic terrain", tiles, terrainCells: cells, hour: 12, ground: "grass", relief, seed,
         undulation: { enabled: false, intensity: 0, seed }, objects: [] };
   }, [tiles, cellAt, includeCell, heightAt, tileType, relief, seed]);
   return <DebugGround scene={scene} includeWater={!!debug?.dryWater} waterOnly={waterOnly} />;
}
