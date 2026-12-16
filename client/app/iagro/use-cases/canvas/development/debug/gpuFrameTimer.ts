interface TimerExtension { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

/** Asynchronous queries: never wait for the GPU or read an unfinished result. */
export function createGpuFrameTimer(gl: WebGL2RenderingContext) {
   const extension = gl.getExtension("EXT_disjoint_timer_query_webgl2") as TimerExtension | null;
   let active: WebGLQuery | null = null;
   const pending: WebGLQuery[] = [];
   let milliseconds: number | null = null;
   let frame = 0;
   const clearPending = () => { pending.splice(0).forEach(query => gl.deleteQuery(query)); milliseconds = null; };
   return {
      supported: !!extension,
      begin() {
         if (!extension || gl.isContextLost() || active || ++frame % 10 !== 0 || pending.length >= 4) return;
         if (gl.getQuery(extension.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
         active = gl.createQuery();
         if (active) gl.beginQuery(extension.TIME_ELAPSED_EXT, active);
      },
      end() {
         if (!extension || !active) return;
         if (!gl.isContextLost()) gl.endQuery(extension.TIME_ELAPSED_EXT);
         pending.push(active); active = null;
      },
      poll() {
         if (!extension || gl.isContextLost()) { clearPending(); return null; }
         if (!pending.length) return milliseconds;
         if (gl.getParameter(extension.GPU_DISJOINT_EXT)) { clearPending(); return null; }
         while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
            const query = pending.shift()!;
            const elapsed = Number(gl.getQueryParameter(query, gl.QUERY_RESULT)) / 1_000_000;
            if (Number.isFinite(elapsed) && elapsed >= 0) milliseconds = elapsed;
            gl.deleteQuery(query);
         }
         return milliseconds;
      },
      dispose() {
         if (extension && active) {
            if (!gl.isContextLost()) gl.endQuery(extension.TIME_ELAPSED_EXT);
            gl.deleteQuery(active); active = null;
         }
         clearPending();
      },
   };
}
