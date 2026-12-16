import { staticCanvas } from "@/iagro/use-cases/staticCanvas";
import { HISTORY_LIMIT } from "./editor-document.slice";
import { EditorSnapshot } from "./editor.prototype";
import { scenarioRepository } from "./editor.repository";
import type { EditorSlice, EditorPersistenceSlice } from "./editor.types";

export const createEditorPersistenceSlice: EditorSlice<EditorPersistenceSlice> = (set, get) => {
   let saving: Promise<void> | null = null;
   const report = (error: unknown) => set({ status: error instanceof Error ? error.message : "Error del proyecto" });
   const withBackupLock = async (action: () => Promise<void>) => {
      if (get().busy || !get().ready) return;
      set({ busy: true });
      try {
         await get().save();
         if (get().savedRevision === get().revision) await action();
      } catch (error) { report(error); }
      finally { set({ busy: false }); }
   };
   return {
      status: staticCanvas ? "Vista del JSON incluido" : "Cargando proyecto…", ready: false, busy: false, savedRevision: 0, backups: [],
      load: async () => {
         if (staticCanvas || get().ready) return;
         try { set({ db: await scenarioRepository.load(), ready: true, past: [], future: [], status: "Guardado en el proyecto" }); }
         catch { set({ status: "Vista del JSON incluido. Para editar, inicia el servidor local.", ready: false }); }
      },
      save: async () => {
         if (saving) return saving;
         if (!get().ready || get().revision === get().savedRevision) return;
         saving = (async () => {
            try {
               while (get().revision !== get().savedRevision) {
                  const { revision, db } = get();
                  set({ status: "Guardando…" });
                  await scenarioRepository.save(db);
                  set({ savedRevision: revision });
               }
               set({ status: "Guardado en el proyecto" });
            } catch (error) { report(error); }
            finally { saving = null; }
         })();
         return saving;
      },
      listBackups: async () => {
         try { set({ backups: await scenarioRepository.listBackups() }); } catch (error) { report(error); }
      },
      backup: () => withBackupLock(async () => {
         await scenarioRepository.backup(); await get().listBackups(); set({ status: "Backup creado" });
      }),
      restore: (name) => withBackupLock(async () => {
         const snapshot = new EditorSnapshot(get().db, get().scenarioId);
         const database = await scenarioRepository.restore(name), revision = get().revision + 1;
         set({ db: database, revision, savedRevision: revision, past: [...get().past, snapshot].slice(-HISTORY_LIMIT), future: [],
            selectedId: null, focusId: null, draft: null, dragging: false, status: "Backup restaurado; estado anterior respaldado" });
         await get().listBackups();
      }),
   };
};
