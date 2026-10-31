import { Camera, Group, Scene, WebGLRenderTarget, type WebGLRenderer } from "three";
import { expect, it, vi } from "vitest";
import { prepareRestoredScene } from "./prepareEffects";

it("compiles a restored scene once per output, serially, with lights available", async () => {
   const root = new Group(), scene = new Scene(), camera = new Camera();
   root.visible = false;
   scene.add(root);
   const previous = new WebGLRenderTarget();
   let target = previous;
   let finishScreen: () => void;
   const compileAsync = vi.fn()
      .mockImplementationOnce(() => {
         expect(root.visible).toBe(true);
         expect(target).toBeNull();
         return new Promise<void>(resolve => { finishScreen = resolve; });
      })
      .mockImplementationOnce(() => {
         expect(root.visible).toBe(true);
         expect(target).toBeInstanceOf(WebGLRenderTarget);
         return Promise.resolve();
      });
   const gl = { getRenderTarget: () => target, setRenderTarget: value => { target = value; }, compileAsync } as unknown as WebGLRenderer;
   const task = prepareRestoredScene(gl, scene, camera, root);
   expect(compileAsync).toHaveBeenCalledOnce();
   expect(target).toBe(previous);
   expect(root.visible).toBe(false);
   finishScreen!();
   await task;
   expect(compileAsync).toHaveBeenCalledTimes(2);
   expect(compileAsync).toHaveBeenNthCalledWith(1, scene, camera);
   expect(target).toBe(previous);
   expect(root.visible).toBe(false);
   previous.dispose();
});

it("restores renderer state and reports compilation failures", async () => {
   const root = new Group(), scene = new Scene(), camera = new Camera();
   root.visible = false;
   let target: WebGLRenderTarget | null = null;
   const gl = { getRenderTarget: () => target, setRenderTarget: value => { target = value; }, compileAsync: vi.fn(() => { throw new Error("Shader failed"); }) } as unknown as WebGLRenderer;
   await expect(prepareRestoredScene(gl, scene, camera, root)).rejects.toThrow("Shader failed");
   expect(target).toBeNull();
   expect(root.visible).toBe(false);
});
