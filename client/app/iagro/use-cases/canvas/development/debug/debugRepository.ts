import { debugSettingsSchema, type DebugCommand } from "./debugSettings";

export const DEBUG_ENDPOINT = "/api/canvas-debug";
let queue: Promise<unknown> = Promise.resolve();
let latest: ReturnType<typeof request> | null = null;

async function request(command?: DebugCommand) {
   const response = await fetch(DEBUG_ENDPOINT, {
      method: command ? "PUT" : "GET", cache: "no-store",
      ...(command ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(command), keepalive: true } : {}),
   });
   if (!response.ok) throw new Error("No se pudo guardar la configuración. Revisa el servidor local.");
   return debugSettingsSchema.parse(await response.json());
}

export const debugRepository = {
   load: () => request(),
   save: (command: DebugCommand) => {
      const pending = queue.then(() => request(command));
      latest = pending;
      queue = pending.catch(() => undefined);
      return pending;
   },
   flush: () => latest ?? Promise.resolve(),
};
