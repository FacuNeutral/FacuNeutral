import { databaseSchema, type ScenarioDatabase } from "@/iagro/use-cases/canvas/data/scenarioSchema";

async function request(route = "", method = "GET", body?: unknown): Promise<unknown> {
   const response = await fetch(`/api/scenarios${route}`, {
      method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
   });
   if (!response.ok) throw new Error("No se pudo guardar en el proyecto. Reintenta con el servidor local activo.");
   return response.json();
}
export const scenarioRepository = {
   load: async () => databaseSchema.parse(await request()),
   save: async (database: ScenarioDatabase) => { await request("", "PUT", database); },
   backup: async () => { await request("/backups", "POST", {}); },
   restore: async (name: string) => databaseSchema.parse(await request("/restore", "POST", { name })),
   listBackups: async () => await request("/backups") as string[],
};
