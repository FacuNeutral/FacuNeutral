import { BufferGeometry, Float32BufferAttribute, Material, Mesh, Object3D, OrthographicCamera, Texture, WebGLRenderTarget, type Scene, type WebGLRenderer } from "three";

/** Warm fullscreen materials owned by postprocessing passes without rendering the scene or touching their uniforms. */
export async function prepareEffectPrograms(gl: WebGLRenderer, _scene: Scene, passes: unknown[]) {
   const materials = new Set<Material>(), visited = new Set<unknown>();
   const collect = (value: unknown, depth: number) => {
      if (!value || typeof value !== "object" || visited.has(value)) return;
      visited.add(value);
      if (value instanceof Material) { materials.add(value); return; }
      if (value instanceof Texture || value instanceof Object3D || depth > 5) return;
      if (Array.isArray(value)) { value.forEach(child => collect(child, depth + 1)); return; }
      if ("fullscreenMaterial" in value) collect(value.fullscreenMaterial, depth + 1);
      if ("material" in value) collect(value.material, depth + 1);
      for (const [key, child] of Object.entries(value)) {
         if (/pass|quad|material|effect/i.test(key)) collect(child, depth + 1);
      }
   };
   passes.forEach(pass => collect(pass, 0));
   // Match the libraries' fullscreen triangle attributes; a normal-bearing plane creates
   // a different program key even for shaders that never read the normal attribute.
   const geometry = new BufferGeometry();
   geometry.setAttribute("position", new Float32BufferAttribute([-1, -1, 3, -1, -1, 3], 2));
   geometry.setAttribute("uv", new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
   const camera = new OrthographicCamera(), target = new WebGLRenderTarget(1, 1);
   const pending: Promise<unknown>[] = [];
   try {
      for (const material of materials) {
         const mesh = new Mesh(geometry, material), previous = gl.getRenderTarget();
         try {
            // Fullscreen passes own unlit scenes; farm lights/fog would create unused variants.
            pending.push(gl.compileAsync(mesh, camera));
            gl.setRenderTarget(target); pending.push(gl.compileAsync(mesh, camera));
         } finally { gl.setRenderTarget(previous); }
         await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      }
      await Promise.all(pending);
   } finally { target.dispose(); geometry.dispose(); }
}
