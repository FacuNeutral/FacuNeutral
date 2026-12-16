export interface GpuHardwareSample {
   index: number;
   name: string;
   utilizationPercent: number | null;
   temperatureC: number | null;
   memoryUsedMiB: number | null;
   memoryTotalMiB: number | null;
   temperatureLimitC?: number | null;
   performanceState?: string | null;
   graphicsClockMHz?: number | null;
   memoryClockMHz?: number | null;
   powerWatts?: number | null;
}

/** Driver-reported throttling thresholds, in the same device order as the GPU query. */
export function parseNvidiaThermalLimits(report: string): Array<number | null> {
   return report.split(/(?:^|\r?\n)GPU [^\r\n]+\r?\n/).slice(1).map(section => {
      const match = /GPU Slowdown Temp\s*:\s*(\d+)\s*C/.exec(section);
      const value = match ? Number(match[1]) : null;
      return value !== null && value > 0 ? value : null;
   });
}
export interface HardwareTelemetry {
   available: boolean;
   sampledAt: string;
   gpus: GpuHardwareSample[];
}

/** NVIDIA can report N/A for individual sensors even when the driver is present. */
export function parseNvidiaTelemetry(csv: string): GpuHardwareSample[] {
   const number = (value: string | undefined) => value?.trim() && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
   return csv.trim().split(/\r?\n/).flatMap(line => {
      const fields = line.split(",").map(field => field.trim());
      const index = number(fields[0]);
      if ((fields.length !== 6 && fields.length !== 10) || index === null || !fields[1]) return [];
      const utilization = number(fields[2]);
      return [{ index, name: fields[1], utilizationPercent: utilization !== null && utilization <= 100 ? utilization : null,
         temperatureC: number(fields[3]), memoryUsedMiB: number(fields[4]), memoryTotalMiB: number(fields[5]),
         ...(fields.length === 10 ? {
            performanceState: /^P\d+$/.test(fields[6]) ? fields[6] : null,
            graphicsClockMHz: number(fields[7]), memoryClockMHz: number(fields[8]), powerWatts: number(fields[9]),
         } : {}),
      }];
   });
}
