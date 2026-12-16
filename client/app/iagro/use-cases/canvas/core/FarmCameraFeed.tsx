import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CopyPass, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { Color, Euler, PerspectiveCamera, Quaternion, SRGBColorSpace, Vector3, WebGLRenderTarget } from "three";
import type { Object3D, Scene, WebGLRenderer } from "three";
import { InfraredVisionEffect } from "../environment/effects/InfraredVisionEffect";
import type { InfraredSettings } from "../environment/effects/infraredVision";
import { insideCorral, type CorralLayout } from "../scene/assemblies/corralLayout";
import { motionScheduleIncludes, useFarmControls } from "@/iagro/use-cases/dashboard/data/farmControls";
import { useStages } from "../state/stagesStore";
import { defaultCameraView, useFarmCameraCapture } from "./canvasCapture";

const width = 384, height = 216, frameInterval = 1 / 8;

interface FarmCameraFeedProps {
   settings: InfraredSettings;
   subjects: ReadonlyMap<string, "ave" | "humano">;
   corrals: readonly CorralLayout[];
   infraredAvailable: boolean;
}

export default function FarmCameraFeed(props: FarmCameraFeedProps) {
   const request = useFarmCameraCapture(state => state.request);
   const cameraMode = useFarmControls(state => state.cameraMode);
   const watchMotion = useFarmControls(state => state.motionSchedule.enabled);
   const mode = props.infraredAvailable ? cameraMode ?? props.settings.mode : "off";
   return <>
      {request && <CameraCapture key={request.id} request={request} {...props} settings={{ ...props.settings, mode }} />}
      {watchMotion && <OutdoorMotionMonitor subjects={props.subjects} corrals={props.corrals} />}
   </>;
}

function OutdoorMotionMonitor({ subjects, corrals }: Pick<FarmCameraFeedProps, "subjects" | "corrals">) {
   const sample = useRef({
      elapsed: 0, quiet: 0, active: false, cycle: -1,
      position: new Vector3(), positions: new Map<string, Vector3>(),
   });
   useFrame(({ scene }, delta) => {
      const state = sample.current;
      state.elapsed += delta;
      if (state.elapsed < .5) return;
      const elapsed = state.elapsed;
      state.elapsed = 0;
      const controls = useFarmControls.getState();
      const now = new Date();
      const cycle = useStages.getState().cycle;
      const scheduled = motionScheduleIncludes(controls.motionSchedule, now);
      if (state.cycle !== cycle || !scheduled) {
         state.positions.clear();
         state.active = false;
         state.quiet = 0;
         state.cycle = cycle;
      }
      if (!scheduled) return;
      let movement = false;
      const sampled = new Set<string>();
      scene.traverseVisible(object => {
         const id = object.userData.sceneObjectId as string | undefined;
         if (!id || !subjects.has(id) || sampled.has(id)) return;
         sampled.add(id);
         const position = object.getWorldPosition(state.position);
         const previous = state.positions.get(id);
         if (previous) {
            const distance = Math.hypot(position.x - previous.x, position.z - previous.z);
            if (distance >= .12 && distance <= 4 && !insideCorral(position.x, position.z, corrals)) movement = true;
            previous.copy(position);
         } else state.positions.set(id, position.clone());
      });
      for (const id of state.positions.keys()) {
         if (!sampled.has(id)) state.positions.delete(id);
      }
      if (movement) {
         if (!state.active) controls.recordOutdoorMotion(now);
         state.active = true;
         state.quiet = 0;
      } else {
         state.quiet += elapsed;
         if (state.quiet >= 3) state.active = false;
      }
   });
   return null;
}

function CameraCapture({ request, settings, subjects, corrals }: FarmCameraFeedProps & { request: NonNullable<ReturnType<typeof useFarmCameraCapture.getState>["request"]> }) {
   const gl = useThree(state => state.gl);
   const scene = useThree(state => state.scene);
   const pipeline = useRef<ReturnType<typeof createPipeline> | null>(null);
   const head = useRef<Object3D>(undefined);
   const elapsed = useRef(frameInterval);
   const manualRotation = useRef(new Quaternion());
   const previousView = useRef({ automatic: true, aim: 0 });
   const offset = useRef(new Quaternion());
   const targetPosition = useRef(new Vector3());
   const infraredEnabled = settings.mode !== "off";

   useLayoutEffect(() => {
      const next = createPipeline(gl, scene, infraredEnabled ? subjects : undefined);
      pipeline.current = next;
      return () => {
         pipeline.current = null;
         if (next.composer) next.composer.dispose();
         else next.output.dispose();
         delete request.canvas.dataset.ready;
         delete request.canvas.dataset.effect;
      };
   }, [gl, scene, request, infraredEnabled, subjects]);
   useLayoutEffect(() => {
      pipeline.current?.infrared?.setSettings(settings);
      pipeline.current?.infrared?.setCorrals(corrals);
   }, [settings, corrals, gl, scene, request, infraredEnabled, subjects]);

   useFrame((_, delta) => {
      elapsed.current += delta;
      const view = pipeline.current;
      if (elapsed.current < frameInterval || !view || view.reading || document.hidden || !request.canvas.isConnected) return;
      const dt = Math.min(.3, elapsed.current);
      elapsed.current = 0;
      if (!head.current?.parent?.parent) {
         head.current = scene.getObjectsByProperty("name", "camera-sensor")
            .find(object => object.userData.sceneObjectId === request.id)?.getObjectByName("camera-pan-tilt");
      }
      const lens = head.current;
      const context = request.canvas.getContext("2d");
      if (!lens || !context) return;
      lens.updateWorldMatrix(true, false);
      view.camera.position.copy(view.origin.set(0, -.008, .56).applyMatrix4(lens.matrixWorld));
      view.camera.quaternion.copy(lens.getWorldQuaternion(view.rotation)).multiply(view.forward);
      const controls = useFarmCameraCapture.getState().views[request.id] ?? defaultCameraView;
      if (!controls.automatic) {
         if (previousView.current.automatic) manualRotation.current.copy(view.camera.quaternion);
         if (controls.aim !== previousView.current.aim) {
            let subject: Object3D | undefined;
            scene.traverse(object => {
               const { sceneObjectId, infraredReveal, centerHeight } = object.userData;
               if (controls.aimAtFarmer
                  ? centerHeight !== undefined && subjects.get(sceneObjectId) === "humano"
                  : infraredReveal && subjects.has(sceneObjectId)) subject = object;
            });
            if (subject) {
               subject.getWorldPosition(targetPosition.current).y += subject.userData.centerHeight ?? .3;
               view.camera.lookAt(targetPosition.current);
               manualRotation.current.copy(view.camera.quaternion);
            }
         }
         view.camera.quaternion.copy(manualRotation.current).multiply(offset.current.setFromEuler(new Euler(controls.tilt, controls.pan, 0, "YXZ")));
      }
      previousView.current = controls;
      view.camera.zoom = controls.zoom;
      view.camera.updateProjectionMatrix();
      view.camera.updateMatrixWorld();

      const target = gl.getRenderTarget(), alpha = gl.getClearAlpha(), autoClear = gl.autoClear, shadows = gl.shadowMap.autoUpdate;
      gl.getClearColor(view.clear);
      const rays = scene.getObjectsByProperty("name", "camera-scan-rays").filter(object => object.visible);
      try {
         rays.forEach(ray => { ray.visible = false; });
         gl.autoClear = !view.composer;
         gl.shadowMap.autoUpdate = false;
         gl.setClearColor(0x202023, 1);
         if (view.composer) view.composer.render(dt);
         else {
            gl.setRenderTarget(view.output);
            gl.render(scene, view.camera);
         }
      } finally {
         rays.forEach(ray => { ray.visible = true; });
         gl.autoClear = autoClear;
         gl.shadowMap.autoUpdate = shadows;
         gl.setClearColor(view.clear, alpha);
         gl.setRenderTarget(target);
      }
      view.reading = true;
      void gl.readRenderTargetPixelsAsync(view.output, 0, 0, width, height, view.pixels).then(pixels => {
         if (!pixels || pipeline.current !== view || !request.canvas.isConnected) return;
         for (let row = 0; row < height; row++) {
            const start = (height - 1 - row) * width * 4;
            view.image.data.set(pixels.subarray(start, start + width * 4), row * width * 4);
         }
         context.putImageData(view.image, 0, 0);
         request.canvas.dataset.ready = "true";
         request.canvas.dataset.effect = settings.mode;
      }).catch(() => {
         if (pipeline.current === view) delete request.canvas.dataset.ready;
      }).finally(() => { view.reading = false; });
   });
   return null;
}

function createPipeline(gl: WebGLRenderer, scene: Scene, subjects?: FarmCameraFeedProps["subjects"]) {
   const camera = new PerspectiveCamera(73, width / height, .035, 100);
   const output = new WebGLRenderTarget(width, height);
   output.texture.colorSpace = SRGBColorSpace;
   const infrared = subjects ? new InfraredVisionEffect(scene, camera, new Set(subjects.keys()), subjects, true) : null;
   let composer: EffectComposer | null = null;
   if (infrared) {
      const autoClear = gl.autoClear, toneMapping = gl.toneMapping;
      composer = new EffectComposer(gl);
      composer.autoRenderToScreen = false;
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new EffectPass(camera, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), infrared));
      composer.addPass(new CopyPass(output, false));
      composer.inputBuffer.setSize(width, height);
      composer.outputBuffer.setSize(width, height);
      composer.passes.forEach(pass => pass.setSize(width, height));
      gl.autoClear = autoClear;
      gl.toneMapping = toneMapping;
   }
   return { camera, output, composer, infrared, reading: false, clear: new Color(), pixels: new Uint8Array(width * height * 4),
      image: new ImageData(width, height), origin: new Vector3(), rotation: new Quaternion(),
      forward: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI) };
}
