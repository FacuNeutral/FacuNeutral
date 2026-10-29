import { describe, expect, it, vi } from "vitest";
import { createGpuFrameTimer } from "./gpuFrameTimer";

function context(supported = true) {
   let available = false, disjoint = false;
   const gl = {
      CURRENT_QUERY: 1, QUERY_RESULT_AVAILABLE: 2, QUERY_RESULT: 3,
      getExtension: () => supported ? { TIME_ELAPSED_EXT: 4, GPU_DISJOINT_EXT: 5 } : null,
      isContextLost: () => false, getQuery: () => null,
      createQuery: () => ({}), beginQuery: vi.fn(), endQuery: vi.fn(), deleteQuery: vi.fn(),
      getParameter: vi.fn(() => disjoint),
      getQueryParameter: vi.fn((query: unknown, parameter: number) => parameter === 2 ? available : 2_500_000),
   };
   return { gl, ready: () => { available = true; }, disjoint: () => { disjoint = true; } };
}

describe("asynchronous GPU frame timer", () => {
   it("does not contact the driver when there are no pending samples", () => {
      const fixture = context(), { gl } = fixture, timer = createGpuFrameTimer(gl as unknown as WebGL2RenderingContext);
      for (let i = 0; i < 70; i++) timer.poll();
      expect(gl.getParameter).not.toHaveBeenCalled();
      for (let i = 0; i < 10; i++) { timer.begin(); timer.end(); }
      fixture.ready();
      expect(timer.poll()).toBe(2.5);
      for (let i = 0; i < 70; i++) expect(timer.poll()).toBe(2.5);
      expect(gl.getParameter).toHaveBeenCalledTimes(1);
   });
   it("does not query unsupported hardware", () => {
      const { gl } = context(false), timer = createGpuFrameTimer(gl as unknown as WebGL2RenderingContext);
      for (let i = 0; i < 20; i++) { timer.begin(); timer.end(); }
      expect(timer.supported).toBe(false); expect(timer.poll()).toBeNull();
      expect(gl.beginQuery).not.toHaveBeenCalled();
   });
   it("waits for available results without requesting an unfinished result and releases queries", () => {
      const fixture = context(), { gl } = fixture, timer = createGpuFrameTimer(gl as unknown as WebGL2RenderingContext);
      for (let i = 0; i < 10; i++) { timer.begin(); timer.end(); }
      expect(gl.beginQuery).toHaveBeenCalledTimes(1); expect(gl.endQuery).toHaveBeenCalledTimes(1);
      expect(timer.poll()).toBeNull();
      expect(gl.getQueryParameter.mock.calls.every(([, parameter]) => parameter === gl.QUERY_RESULT_AVAILABLE)).toBe(true);
      fixture.ready(); expect(timer.poll()).toBe(2.5);
      expect(gl.deleteQuery).toHaveBeenCalledTimes(1);
   });
   it("discards disjoint samples and cleans pending resources on disposal", () => {
      const fixture = context(), { gl } = fixture, timer = createGpuFrameTimer(gl as unknown as WebGL2RenderingContext);
      for (let i = 0; i < 20; i++) { timer.begin(); timer.end(); }
      fixture.disjoint(); expect(timer.poll()).toBeNull();
      expect(gl.deleteQuery).toHaveBeenCalledTimes(2);
      timer.dispose(); expect(gl.deleteQuery).toHaveBeenCalledTimes(2);
   });
});
