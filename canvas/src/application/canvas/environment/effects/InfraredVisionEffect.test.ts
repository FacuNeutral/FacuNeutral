import { expect, it } from "vitest";
import { Bone, BufferGeometry, Float32BufferAttribute, Group, MeshBasicMaterial, OrthographicCamera, Scene, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, WebGLRenderTarget, type WebGLRenderer } from "three";
import { InfraredVisionEffect } from "./InfraredVisionEffect";
import { DEFAULT_INFRARED } from "./infraredVision";

it("captures the original animated mesh in place and restores its render state", () => {
   const scene = new Scene(), root = new Group(), bone = new Bone();
   root.userData.sceneObjectId = "moving-entity";
   root.position.set(3, 0, 2);
   const geometry = new BufferGeometry();
   geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
   geometry.setAttribute("skinIndex", new Uint16BufferAttribute(new Array(12).fill(0), 4));
   geometry.setAttribute("skinWeight", new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
   const material = new MeshBasicMaterial(), mesh = new SkinnedMesh(geometry, material);
   mesh.name = "animated-surface";
   mesh.add(bone);
   root.add(mesh); scene.add(root);
   scene.updateMatrixWorld(true);
   const skeleton = new Skeleton([bone]);
   mesh.bind(skeleton);
   const camera = new OrthographicCamera(-10, 10, 10, -10, .1, 100);
   camera.position.set(8, 8, 8); camera.lookAt(0, 0, 0);
   const effect = new InfraredVisionEffect(scene, camera, new Set(["moving-entity"]));
   effect.setSettings({ ...DEFAULT_INFRARED, mode: "scanning", scanDuration: .001 });
   const input = new WebGLRenderTarget(16, 16);
   let capturedPoint = new Vector3();
   let renderedCamera: OrthographicCamera | null = null;
   let capturedMesh: SkinnedMesh | null = null;
   const renderedScenes = new Set<Scene>();
   const renderer = {
      toneMappingExposure: 1, autoClear: true, shadowMap: { autoUpdate: true },
      getSize: (size: { set: (x: number, y: number) => unknown }) => size.set(640, 480),
      getRenderTarget: () => null, getClearColor: (color: { set: (value: string) => unknown }) => color.set("black"),
      getClearAlpha: () => 1, setRenderTarget: () => {}, setClearColor: () => {},
      render: (mask: Scene, activeCamera: OrthographicCamera) => {
         renderedCamera = activeCamera;
         renderedScenes.add(mask);
         mask.updateMatrixWorld(true);
         const sourceMesh = mask.getObjectByName(mesh.name) as SkinnedMesh;
         if (!sourceMesh) return;
         capturedMesh = sourceMesh;
         capturedPoint = sourceMesh.applyBoneTransform(0, new Vector3()).applyMatrix4(sourceMesh.matrixWorld);
      },
   } as unknown as WebGLRenderer;
   try {
      effect.update(renderer, input, .01);
      // No main-scene render or discovery occurs between these animation frames.
      root.position.set(-2, 1, 4); root.rotation.y = .7;
      bone.position.set(.4, .2, 0);
      camera.position.x += 2;
      const replacementCamera = camera.clone();
      replacementCamera.zoom = 1.6;
      replacementCamera.position.x += 3;
      replacementCamera.updateProjectionMatrix();
      effect.mainCamera = replacementCamera;
      effect.update(renderer, input, .01);
      scene.updateMatrixWorld(true);
      const sourcePoint = mesh.applyBoneTransform(0, new Vector3()).applyMatrix4(mesh.matrixWorld);
      expect(capturedPoint.distanceTo(sourcePoint)).toBeLessThan(1e-6);
      expect(capturedMesh).toBe(mesh);
      expect(mesh.parent).toBe(root);
      expect(mesh.material).toBe(material);
      expect(mesh.layers.mask).toBe(1);
      expect(replacementCamera.layers.mask).toBe(1);
      expect(renderedCamera).toBe(replacementCamera);
      expect(renderedScenes.size).toBe(2);
      expect(effect.uniforms.get("heatMask")!.value).not.toBe(effect.uniforms.get("heatAnnotations")!.value);
      expect(replacementCamera.matrixWorld.elements[12]).toBe(replacementCamera.position.x);
      const children = [...scene.children];
      renderer.render = () => { throw new Error("Capture failed"); };
      expect(() => effect.update(renderer, input, .01)).toThrow("Capture failed");
      expect(mesh.material).toBe(material);
      expect(mesh.layers.mask).toBe(1);
      expect(replacementCamera.layers.mask).toBe(1);
      expect(scene.children).toEqual(children);
      expect(scene.background).toBeNull();
      expect(renderer.autoClear).toBe(true);
      expect(renderer.shadowMap.autoUpdate).toBe(true);
   } finally {
      effect.dispose(); input.dispose(); geometry.dispose(); material.dispose(); skeleton.dispose();
   }
});
