import type { ScenarioDatabase, Scenario } from "@/iagro/use-cases/canvas/data/scenarioSchema";

export interface Prototype<T> { clone(): T }

/** History owns deep copies: live placements can never mutate an earlier revision. */
export class EditorSnapshot implements Prototype<EditorSnapshot> {
   private readonly database: ScenarioDatabase;
   constructor(database: ScenarioDatabase, readonly scenarioId: Scenario["id"]) {
      this.database = structuredClone(database);
   }
   clone(): EditorSnapshot {
      return new EditorSnapshot(this.database, this.scenarioId);
   }
   restore(): ScenarioDatabase {
      return structuredClone(this.database);
   }
}
