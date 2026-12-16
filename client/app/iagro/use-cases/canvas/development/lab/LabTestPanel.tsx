//* @type Component
//* @context Canvas
//* @utility Top-right panel of the model lab: every test run for the selected model, grouped as group > subgroup > view with its OK / False result.

import { useEffect, useMemo, useState } from "react";
import { labSnapshotUrl, loadLabResults, type LabTestEntry, type LabTestResults } from "./labTestApi";

const STATUS_STYLE = { ok: "text-emerald-400", false: "text-red-400", pending: "text-neutral-400" } as const;
const STATUS_TEXT = { ok: "OK", false: "False", pending: "Pendiente" } as const;

export default function LabTestPanel({ modelId, modelLabel, refreshKey, running }: { modelId: string; modelLabel: string; refreshKey: number; running: boolean }) {
   const [results, setResults] = useState<LabTestResults | null>(null);
   const [open, setOpen] = useState(true);
   const [preview, setPreview] = useState<LabTestEntry | null>(null);

   useEffect(() => {
      let alive = true;
      const refresh = () => loadLabResults(modelId).then((value) => { if (alive) setResults(value); });
      void refresh();
      // Runs started from the terminal (headless) write the same files, so the panel keeps polling.
      const timer = window.setInterval(refresh, 2500);
      return () => { alive = false; window.clearInterval(timer); };
   }, [modelId, refreshKey]);

   const tree = useMemo(() => {
      const groups = new Map<string, Map<string, LabTestEntry[]>>();
      for (const test of results?.tests ?? []) {
         const subgroups = groups.get(test.group) ?? new Map<string, LabTestEntry[]>();
         subgroups.set(test.subgroup, [...(subgroups.get(test.subgroup) ?? []), test]);
         groups.set(test.group, subgroups);
      }
      return groups;
   }, [results]);

   const total = results?.tests.length ?? 0;
   const failed = results?.tests.filter((test) => test.status === "false").length ?? 0;

   return (
      <div className="absolute right-3 top-3 z-10 flex max-h-[calc(100%_-_15rem)] w-80 flex-col rounded-lg border border-neutral-700 bg-neutral-900/95 text-xs text-neutral-100 shadow-xl backdrop-blur">
         <button className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-semibold" onClick={() => setOpen((value) => !value)}>
            <span>Tests · {modelLabel}</span>
            <span className={failed ? "text-red-400" : "text-neutral-400"}>{running ? "ejecutando…" : total ? `${total - failed}/${total} OK` : "sin tests"}</span>
         </button>
         {open && <div className="min-h-0 flex-1 overflow-y-auto border-t border-neutral-800 px-3 py-2">
            {total === 0 && <p className="text-neutral-400">Este modelo todavía no tiene tests. Activa un modo de testing en la configuración inferior y ejecuta las pruebas.</p>}
            {results && total > 0 && <p className="mb-2 text-[10px] uppercase tracking-wide text-neutral-500">Modo {results.mode}{results.finishedAt ? "" : " · en curso"}</p>}
            {[...tree].map(([group, subgroups]) => <section key={group} className="mb-2">
               <h3 className="font-bold text-amber-400">{group}</h3>
               {[...subgroups].map(([subgroup, tests]) => <div key={subgroup} className="ml-2">
                  <h4 className="font-semibold text-neutral-200">- {subgroup}</h4>
                  <ul className="ml-3">
                     {tests.map((test) => <li key={test.id} className="flex justify-between gap-2" title={test.note}>
                        <button className="flex items-center gap-2 text-left hover:text-amber-300 disabled:cursor-default disabled:hover:text-inherit" disabled={!test.file} onClick={() => setPreview(test)}>
                           {test.file && <img src={labSnapshotUrl(test.file, test.at)} alt={test.label} loading="lazy" className="h-7 w-12 rounded border border-neutral-700 object-cover" />}
                           <span>{test.label}</span></button><span className={`font-bold ${STATUS_STYLE[test.status]}`}>{STATUS_TEXT[test.status]}</span>
                     </li>)}
                  </ul>
               </div>)}
            </section>)}
         </div>}
         {preview?.file && <div className="fixed inset-0 z-50 flex cursor-zoom-out flex-col items-center justify-center gap-2 bg-black/80 p-6" onClick={() => setPreview(null)}>
            <img src={labSnapshotUrl(preview.file, preview.at)} alt={preview.label} className="max-h-[85vh] max-w-full rounded border border-neutral-700" />
            <p className="text-xs text-neutral-200">{[preview.group, preview.subgroup, preview.label, preview.note].filter(Boolean).join(" / ")}</p>
         </div>}
      </div>
   );
}
