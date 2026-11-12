import { BufferGeometry, Float32BufferAttribute, Light, Material, Mesh, Object3D, OrthographicCamera, PointLight, Scene, Texture, WebGLRenderTarget, type Camera, type WebGLRenderer } from "three";

/** A tablet adds a point light, which changes every lit material's shader key. Keep
 * those programs resident before runtime actor visibility/poses change the light count. */
export async function prepareStoryLighting(gl: WebGLRenderer, scene: Scene, camera: Camera, retained: Material[]) {
   const lighting = new Scene();
   lighting.fog = scene.fog;
   lighting.environment = scene.environment;
   const meshes: Mesh[] = [];
   let fixedPointLights = 0;
   scene.traverse(object => {
      if (object instanceof Light) lighting.add(object.clone());
      if (object instanceof PointLight) {
         let dynamic = false;
         for (let parent = object.parent; parent; parent = parent.parent) dynamic ||= parent.userData.opacity !== undefined || !!parent.userData.sceneObjectId;
         if (!dynamic) fixedPointLights++;
      }
      if (object instanceof Mesh) {
         const copy = (material: Material, preserveHooks = true) => {
            const result = material.clone();
            if (preserveHooks) {
               result.onBeforeCompile = material.onBeforeCompile;
               result.customProgramCacheKey = material.customProgramCacheKey;
            }
            retained.push(result);
            return result;
         };
         let room = false, actor = false;
         for (let parent = object.parent; parent; parent = parent.parent) {
            room ||= parent.userData.opacity !== undefined;
            actor ||= !!parent.userData.sceneObjectId;
         }
         for (const mode of ["normal", ...(room ? ["fade"] : []), ...(actor ? ["dissolve", "dissolve-appearance"] : [])]) {
            const proxy = object.clone(false);
            const prepare = (material: Material) => {
               const result = copy(material, mode !== "dissolve");
               if (mode === "fade") result.transparent = !material.transparent;
               if (mode.startsWith("dissolve")) { result.transparent = false; result.alphaHash = true; }
               return result;
            };
            proxy.material = Array.isArray(object.material) ? object.material.map(prepare) : prepare(object.material);
            meshes.push(proxy);
         }
      }
   });
   const lights = lighting.children.filter(object => object instanceof PointLight);
   const target = new WebGLRenderTarget(1, 1);
   const extra = new PointLight();
   // Actor groups can be hidden for one pose commit, then reveal a tablet light.
   // Interior cutaways and actor hierarchies can hide several lights together.
   // Fixed farm lights stay present; the tablet can add one additional light.
   const counts = Array.from({ length: lights.length - fixedPointLights + 2 }, (_, index) => fixedPointLights + index);
   performance.mark?.("canvas-story-preload-start", { detail: { pointLights: lights.length, meshes: meshes.length } });
   try {
      for (const count of counts) {
         lights.forEach((light, index) => { light.visible = index < count; });
         if (count > lights.length) lighting.add(extra); else lighting.remove(extra);
         for (const output of [null, target]) {
            const pending: Promise<unknown>[] = [];
            let submitted = performance.now();
            for (const mesh of meshes) {
               // The owning viewport clears this list when unmounted or recreated.
               if (!retained.length) return;
               const previous = gl.getRenderTarget();
               try { gl.setRenderTarget(output); pending.push(gl.compileAsync(mesh, camera, lighting)); }
               finally { gl.setRenderTarget(previous); }
               if (performance.now() - submitted >= 4) {
                  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
                  submitted = performance.now();
               }
            }
            await Promise.all(pending);
         }
      }
   } finally { target.dispose(); performance.mark?.("canvas-story-preload-end"); }
}

/** Prepare cached assets in small batches before a story can introduce them. */
export async function prepareStoryModel(gl: WebGLRenderer, scene: Scene, camera: Camera, root: Object3D) {
   const textures = new Set<Texture>(), meshes: Mesh[] = [];
   root.traverse(object => {
      if (!(object instanceof Mesh)) return;
      meshes.push(object);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
         for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
      }
   });
   const yieldFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
   for (const texture of textures) {
      gl.initTexture(texture);
      await yieldFrame();
   }
   const target = new WebGLRenderTarget(1, 1);
   try {
      for (const mesh of meshes) {
         for (const output of [null, target]) {
            const previous = gl.getRenderTarget();
            let compilation: Promise<unknown>;
            try { gl.setRenderTarget(output); compilation = gl.compileAsync(mesh, camera, scene); }
            finally { gl.setRenderTarget(previous); }
            await compilation;
         }
         await yieldFrame();
      }
   } finally { target.dispose(); }
}

/** Restore the whole scene with two compilations instead of cloning and compiling every mesh. */
export async function prepareRestoredScene(gl: WebGLRenderer, scene: Scene, camera: Camera, root: Object3D) {
   const compile = (target: WebGLRenderTarget | null) => {
      const previousTarget = gl.getRenderTarget(), visible = root.visible;
      try {
         // Include the restored lights while Three synchronously collects shader variants.
         root.visible = true;
         gl.setRenderTarget(target);
         return gl.compileAsync(scene, camera);
      } finally {
         root.visible = visible;
         gl.setRenderTarget(previousTarget);
      }
   };
   const target = new WebGLRenderTarget(1, 1);
   try {
      // Await each output variant before another compilation can change currentProgram.
      await compile(null);
      await compile(target);
   } finally { target.dispose(); }
}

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
