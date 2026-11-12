import { Camera, Group, Scene, Mesh, BoxGeometry, MeshStandardMaterial, PointLight, Texture, WebGLRenderTarget, type WebGLRenderer } from "three";
import { expect, it, vi } from "vitest";
import { prepareRestoredScene, prepareStoryModel, prepareStoryLighting } from "./prepareEffects";

it("warms light-count variants while retaining programs and preserving the live scene", async () => {
   vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { queueMicrotask(() => callback(0)); return 1; });
   const scene = new Scene(), camera = new Camera(), light = new PointLight();
   const room = new Group(); room.userData.opacity = 0; room.visible = false; room.add(light);
   const material = new MeshStandardMaterial(), mesh = new Mesh(new BoxGeometry(), material);
   scene.add(room, mesh);
   const retained: import("three").Material[] = [], counts: number[] = [];
   let target: WebGLRenderTarget | null = null;
   const gl = { getRenderTarget: () => target, setRenderTarget: value => { target = value; }, compileAsync: vi.fn(async (proxy, _, lighting) => {
      counts.push(lighting.children.filter(node => node instanceof PointLight && node.visible).length);
      expect(proxy.material).not.toBe(material);
      expect(proxy.material.onBeforeCompile).toBe(material.onBeforeCompile);
   }) } as unknown as WebGLRenderer;
   try {
      await prepareStoryLighting(gl, scene, camera, retained);
      expect(counts).toEqual([0, 0, 1, 1, 2, 2]);
      expect(scene.children).toEqual([room, mesh]);
      expect(room.visible).toBe(false);
      expect(light.visible).toBe(true);
      expect(mesh.material).toBe(material);
      expect(retained).toHaveLength(1);
      expect(target).toBeNull();
   } finally { retained.forEach(material => material.dispose()); vi.unstubAllGlobals(); }
});

it("uploads shared model textures once and prepares both outputs without attaching an actor", async () => {
   vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { queueMicrotask(() => callback(0)); return 1; });
   try {
      const scene = new Scene(), root = new Group(), camera = new Camera();
      const texture = new Texture(), material = new MeshStandardMaterial({ map: texture, emissiveMap: texture });
      root.add(new Mesh(new BoxGeometry(), material), new Mesh(new BoxGeometry(), material));
      const previous = new WebGLRenderTarget();
      let target = previous;
      const gl = { initTexture: vi.fn(), compileAsync: vi.fn(async () => {}), getRenderTarget: () => target, setRenderTarget: value => { target = value; } } as unknown as WebGLRenderer;
      await prepareStoryModel(gl, scene, camera, root);
      expect(gl.initTexture).toHaveBeenCalledTimes(1);
      expect(gl.compileAsync).toHaveBeenCalledTimes(4);
      expect(target).toBe(previous);
      expect(root.parent).toBeNull();
      expect((root.children[0] as Mesh).material).toBe(material);
   } finally { vi.unstubAllGlobals(); }
});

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
