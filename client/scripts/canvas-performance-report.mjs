/** Summaries describe 500 ms debug windows, not a distribution of individual frames. */
export function summarize(samples) {
   const values = new Map();
   const add = (key, value) => {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return;
      if (!values.has(key)) values.set(key, []);
      values.get(key).push(value);
   };
   const hardwareSeen = new Set();
   for (const sample of samples) {
      for (const [key, value] of Object.entries(sample.metrics)) {
         if (key !== "gpuMs" || sample.metrics.gpuTimingSupported) add(key, value);
      }
      const hardware = sample.hardware;
      if (!hardware?.available || hardwareSeen.has(hardware.sampledAt)) continue;
      hardwareSeen.add(hardware.sampledAt);
      for (const gpu of hardware.gpus) for (const [key, value] of Object.entries(gpu)) {
         if (key !== "index" && key !== "name") add(`gpu:${gpu.index}:${key}`, value);
      }
   }
   return Object.fromEntries([...values].map(([key, entries]) => {
      entries.sort((a, b) => a - b);
      return [key, { count: entries.length, min: entries[0], max: entries.at(-1),
         mean: entries.reduce((sum, value) => sum + value, 0) / entries.length,
         p95: entries[Math.ceil(entries.length * 0.95) - 1] }];
   }));
}

export function compareReports(baseline, current) {
   const mismatches = ["scenario", "options", "environment"].filter(key =>
      JSON.stringify(baseline[key]) !== JSON.stringify(current[key]));
   if (JSON.stringify(baseline.workload) !== JSON.stringify(current.workload)) mismatches.push("workload");
   for (const key of ["durationMs", "warmupMs"]) if (baseline[key] !== current[key]) mismatches.push(key);
   return { comparable: mismatches.length === 0, mismatches,
      means: Object.fromEntries(Object.entries(current.summary).map(([key, value]) => {
         const before = baseline.summary[key]?.mean;
         return [key, { before: before ?? null, after: value.mean,
            delta: before === undefined ? null : value.mean - before,
            percent: before ? 100 * (value.mean - before) / before : null }];
      })) };
}
