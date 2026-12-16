import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseNvidiaTelemetry, parseNvidiaThermalLimits, type HardwareTelemetry } from "./src/application/canvas/development/debug/hardwareTelemetry";

const execute = promisify(execFile);
/** Fixed read-only command; no shell, user input, driver changes or persistent process. */
export function createHardwareReader() {
   let cached: HardwareTelemetry | null = null;
   let pending: Promise<HardwareTelemetry> | null = null;
   let thermalLimits: Array<number | null> = [];
   let thermalSampledAt = 0;
   return async (): Promise<HardwareTelemetry> => {
      if (cached && Date.now() - Date.parse(cached.sampledAt) < 3000) return cached;
      if (pending) return pending;
      pending = (async () => {
         let gpus: HardwareTelemetry["gpus"] = [];
         try {
            const { stdout } = await execute("nvidia-smi", [
               "--query-gpu=index,name,utilization.gpu,temperature.gpu,memory.used,memory.total,pstate,clocks.current.graphics,clocks.current.memory,power.draw", "--format=csv,noheader,nounits",
            ], { timeout: 2000, windowsHide: true, maxBuffer: 64_000 });
            gpus = parseNvidiaTelemetry(stdout);
            if (gpus.length && Date.now() - thermalSampledAt > 300_000) {
               thermalSampledAt = Date.now();
               thermalLimits = [];
               try {
                  const thermal = await execute("nvidia-smi", ["-q", "-d", "TEMPERATURE"], { timeout: 2000, windowsHide: true, maxBuffer: 64_000 });
                  thermalLimits = parseNvidiaThermalLimits(thermal.stdout);
               } catch { /* An unknown thermal capacity remains unclassified. */ }
            }
            gpus = gpus.map((gpu, index) => ({ ...gpu, temperatureLimitC: thermalLimits[index] ?? null }));
         } catch { /* Missing or inaccessible sensors are unavailable, never zero. */ }
         cached = { available: gpus.length > 0, sampledAt: new Date().toISOString(), gpus };
         return cached;
      })();
      try { return await pending; } finally { pending = null; }
   };
}
