import { BlendFunction, Effect } from "postprocessing";
import {
   Box3, BufferGeometry, Camera, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh,
   Material, Matrix4, Mesh, MeshBasicMaterial, Object3D, Scene, Uniform,
   DirectionalLight, HalfFloatType, HemisphereLight, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from "three";
import { DEFAULT_INFRARED, infraredAcquisition, type InfraredSettings } from "./infraredVision";
import { resolveTimeOfDay, TIME_OF_DAY_HOURS } from "../lighting/timeOfDay";
import { insideCorral, type CorralLayout } from "../../scene/assemblies/corralLayout";

const fragment = /* glsl */ `
uniform sampler2D heatMask;
uniform sampler2D heatAnnotations;
uniform sampler2D resultModels;
uniform float resultExposure;
uniform vec2 heatPixel;
uniform float heatTime;
uniform float resultMode;
uniform vec2 revealCenter;
uniform float revealRadius;
uniform float revealAspect;
uniform float revealPhase;
uniform float revealPixel;
uniform vec3 sepiaColor;
uniform vec3 bodyColor;
uniform vec3 bandColor;
uniform vec3 glowColor;
uniform vec3 markerColor;
uniform vec3 laserColor;
vec3 morningToneMap(vec3 color) {
   // Same ACES filmic transform as the main scene, before the final output conversion.
   const mat3 inputMat = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
   const mat3 outputMat = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
   vec3 v = inputMat * (color * resultExposure / 0.6);
   vec3 a = v * (v + 0.0245786) - 0.000090537;
   vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
   return clamp(outputMat * (a / b), 0.0, 1.0);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
   float luma = clamp(dot(inputColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
   vec3 cold = mix(sepiaColor * 0.07, sepiaColor, pow(luma, 0.85));
   vec3 mask = texture2D(heatMask, uv).rgb;
   vec3 annotation = texture2D(heatAnnotations, uv).rgb;
   float indicator = min(annotation.g, annotation.b);
   if (resultMode > 0.5) {
      // Keep the scene's actual lit and textured entity colors, without recoloring scenery.
      cold = mix(cold, morningToneMap(texture2D(resultModels, uv).rgb), mask.r * (1.0 - mask.b));
      if (revealRadius > 0.0) {
         vec2 offset = (uv - revealCenter) * vec2(revealAspect, 1.0);
         float distanceToCenter = length(offset);
         float inner = 1.0 - smoothstep(revealRadius - revealPixel * 2.0, revealRadius, distanceToCenter);
         float cycle = mod(revealPhase, 5.0);
         float natural = smoothstep(0.0, 0.2, cycle) * (1.0 - smoothstep(2.0, 2.2, cycle));
         float pulse = 0.5 + 0.5 * sin(revealPhase * 6.28318530718);
         vec3 naturalColor = mix(inputColor.rgb, vec3(1.0, 0.012, 0.018), mask.r * pulse * 0.8);
         cold = mix(cold, naturalColor, inner * natural);
         float ring = 1.0 - smoothstep(revealPixel * 1.1, revealPixel * 3.2, abs(distanceToCenter - revealRadius));
         float angle = fract(atan(offset.y, offset.x) / 6.28318530718 - revealPhase / 5.0 + 1.0);
         float trail = smoothstep(0.0, 0.42, angle) * (1.0 - smoothstep(0.46, 0.5, angle));
         cold = mix(cold, vec3(1.0, 0.008, 0.018), ring * trail);
      }
      // Draw annotations last so the reveal and its border never cover labels.
      // CSS composites slate-950/45 in sRGB; match that blend before returning to linear.
      vec3 displayColor = mix(cold * 12.92, 1.055 * pow(max(cold, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), cold));
      displayColor = mix(displayColor, vec3(2.0, 6.0, 23.0) / 255.0, annotation.b);
      cold = mix(displayColor / 12.92, pow((displayColor + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), displayColor));
      float outside = min(min(annotation.r * 2.0, annotation.g), annotation.b);
      vec3 statusColor = mix(vec3(0.007499, 0.485150, 0.219526), vec3(1.0, 0.651406, 0.014444), outside / max(indicator, 0.0001));
      float human = min(min(max(annotation.r * 2.0 - annotation.g, 0.0), annotation.g), annotation.b);
      // Match the editor's active-tool violet (#c084fc), expressed in linear color space.
      statusColor = mix(statusColor, vec3(0.527115, 0.230740, 0.973445), human / max(indicator, 0.0001));
      cold = mix(cold, statusColor, indicator);
      cold = mix(cold, vec3(1.0), min(max(annotation.r - annotation.g, 0.0), annotation.b));
      outputColor = vec4(cold, inputColor.a);
      return;
   }
   float halo = 0.0;
   for (int i = 0; i < 8; i++) {
      float angle = float(i) * 0.785398;
      vec2 drift = vec2(sin(uv.y * 90.0 + heatTime * 1.8), -1.0);
      halo += texture2D(heatMask, uv + (vec2(cos(angle), sin(angle)) * 6.0 + drift) * heatPixel).r * 0.125;
   }
   // A screen-space emissive aura adds no lights and never illuminates the environment.
   cold += glowColor * halo * 0.55;
   vec3 body = mix(bodyColor * 1.2, bandColor * 1.45, mask.g) + glowColor * 0.12;
   cold = mix(cold, body, mask.r);
   // Lasers have their own channel: they remain visible without becoming heat sources.
   cold = mix(cold, laserColor * 1.3, mask.b);
   outputColor = vec4(mix(cold, markerColor * 1.25, indicator), inputColor.a);
}
`;

interface Source {
   mesh: Mesh;
   material: Material;
   renderVisible: boolean;
   root?: Object3D;
   laser: boolean;
   originalVisible: boolean;
}
interface Anchor { root: Object3D; local: Box3; source: Source }

const INFRARED_LAYER = 31;

/** Render the original animated entities in place; never create detached model copies.
 * Discovery and exact animated bounds run at 2 Hz. */
export class InfraredVisionEffect extends Effect {
   private target = new WebGLRenderTarget(1, 1);
   private annotationTarget = new WebGLRenderTarget(1, 1);
   private resultTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
   private entityLights = new Group();
   private annotationScene = new Scene();
   private thermal = new MeshBasicMaterial({ color: "red", toneMapped: false });
   private markerMaterial = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, depthTest: false, toneMapped: false });
   private markerGeometry = new BufferGeometry();
   private markers = new Mesh(this.markerGeometry, this.markerMaterial);
   private sources = new Map<Mesh, Source>();
   private anchors: Anchor[] = [];
   private labels = new Map<Object3D, Sprite>();
   private labelMaterials = new Map<string, SpriteMaterial>();
   private settings: InfraredSettings = DEFAULT_INFRARED;
   private scanPhase = 0;
   private scanElapsed = 0;
   private detectionRanks = new Map<string, number>();
   private time = 0;
   private nextDiscovery = -1;
   private black = new Color("black");
   private inverse = new Matrix4();
   private right = new Vector3();
   private up = new Vector3();
   private point = new Vector3();
   private revealPoint = new Vector3();
   private revealEdge = new Vector3();
   private resultTime = 0;
   private viewport = new Vector2();
   private labelHeight = 0.36;
   private renderWidth = 1;
   private renderHeight = 1;
   private corrals: readonly CorralLayout[] = [];

   setCorrals(corrals: readonly CorralLayout[]) { this.corrals = corrals; }

   /** EffectPass updates this when the full compositor changes its active camera. */
   override set mainCamera(camera: Camera) { this.camera = camera; }

   constructor(private scene: Scene, private camera: Camera, private sourceIds: ReadonlySet<string>, private classifications?: ReadonlyMap<string, "ave" | "humano">, private secondaryView = false) {
      super("InfraredVisionEffect", fragment, {
         blendFunction: BlendFunction.NORMAL,
         uniforms: new Map<string, Uniform>([
            ["heatMask", new Uniform(null)], ["heatAnnotations", new Uniform(null)], ["resultModels", new Uniform(null)], ["heatPixel", new Uniform(new Vector2(1, 1))],
            ["heatTime", new Uniform(0)], ["resultExposure", new Uniform(1)],
            ["resultMode", new Uniform(0)],
            ["revealCenter", new Uniform(new Vector2())], ["revealRadius", new Uniform(0)],
            ["revealAspect", new Uniform(1)], ["revealPhase", new Uniform(0)], ["revealPixel", new Uniform(1)],
            ...(["sepiaColor", "bodyColor", "bandColor", "glowColor", "markerColor", "laserColor"] as const)
               .map(key => [key, new Uniform(new Color(DEFAULT_INFRARED[key]))] as [string, Uniform]),
         ]),
      });
      // Keep annotation channels independent of body/laser channels, even where
      // translucent labels overlap moving entities in the full compositor.
      this.annotationScene.background = this.black;
      this.annotationScene.add(this.markers);
      this.markers.frustumCulled = false;
      this.markers.renderOrder = 10;
      this.uniforms.get("heatMask")!.value = this.target.texture;
      this.uniforms.get("heatAnnotations")!.value = this.annotationTarget.texture;
      this.uniforms.get("resultModels")!.value = this.resultTarget.texture;
      // These lights are invisible to the normal camera and active only during capture.
      const morning = resolveTimeOfDay(TIME_OF_DAY_HOURS.morning);
      const fill = new HemisphereLight(morning.hemisphere.sky, morning.hemisphere.ground, morning.hemisphere.intensity);
      const sun = new DirectionalLight(morning.sun.color, morning.sun.intensity);
      sun.position.set(...morning.sun.position);
      fill.layers.set(INFRARED_LAYER); sun.layers.set(INFRARED_LAYER);
      this.entityLights.add(fill, sun);
      this.entityLights.visible = false;
      // Sparse contour bands are evaluated on the animated surface, not in screen space.
      this.thermal.onBeforeCompile = shader => {
         shader.uniforms.infraredTime = this.uniforms.get("heatTime")!;
         shader.vertexShader = `varying vec3 infraredSurface;\n${shader.vertexShader}`.replace(
            "#include <project_vertex>", "infraredSurface = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>");
         shader.fragmentShader = `uniform float infraredTime;\nvarying vec3 infraredSurface;\n${shader.fragmentShader}`.replace(
            "#include <color_fragment>", `
               float contour = sin(infraredSurface.y * 5.0 + infraredSurface.x * 0.7 + infraredSurface.z * 0.8 - infraredTime * 1.95);
               float band = smoothstep(0.94, 0.985, contour);
               diffuseColor.rgb = vec3(1.0, band, 0.0);`);
      };
      this.thermal.customProgramCacheKey = () => "infrared-surface-bands-v3";
   }

   setSettings(settings: InfraredSettings) {
      const modeChanged = settings.mode !== this.settings.mode;
      if (modeChanged) {
         this.scanPhase = 0;
         this.scanElapsed = 0;
         this.resultTime = 0;
         // Shuffle once per entry; all meshes of an entity share the same acquisition.
         const ids = [...this.sourceIds];
         for (let i = ids.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [ids[i], ids[j]] = [ids[j], ids[i]];
         }
         this.detectionRanks = new Map(ids.map((id, rank) => [id, rank]));
      }
      this.settings = settings;
      if (modeChanged) this.setSize(this.renderWidth, this.renderHeight);
      this.uniforms.get("resultMode")!.value = settings.mode === "result" ? 1 : 0;
      for (const key of ["sepiaColor", "bodyColor", "bandColor", "glowColor", "markerColor", "laserColor"] as const) {
         this.uniforms.get(key)!.value.set(settings[key]);
      }
   }

   setSize(width: number, height: number) {
      this.renderWidth = width; this.renderHeight = height;
      // Reduced-resolution silhouettes retain fine outlines without a full-size extra pass.
      const scale = this.settings.mode === "result" ? 1 : 0.75;
      const w = Math.max(1, Math.ceil(width * scale)), h = Math.max(1, Math.ceil(height * scale));
      this.target.setSize(w, h);
      this.annotationTarget.setSize(w, h);
      this.resultTarget.setSize(this.settings.mode === "result" ? w : 1, this.settings.mode === "result" ? h : 1);
      this.uniforms.get("heatPixel")!.value.set(1 / w, 1 / h);
   }

   private discover() {
      const present = new Set<Mesh>(), roots = new Set<Object3D>();
      this.scene.traverse(node => {
         if (!(node instanceof Mesh)) return;
         let root: Object3D | undefined;
         for (let parent: Object3D | null = node; parent; parent = parent.parent) {
            if (this.sourceIds.has(parent.userData.sceneObjectId)) root = parent;
         }
         const laser = !!node.geometry.getAttribute("laserAxis");
         if (laser && this.secondaryView) return;
         if (!root && !laser) return;
         // Decorative dust and status labels are not thermal surfaces.
         if (root && (node instanceof InstancedMesh || node.name.toLowerCase().includes("dust"))) return;
         present.add(node);
         if (root) roots.add(root);
         if (this.sources.has(node)) return;
         let maskMaterial: Material = this.thermal;
         if (laser) {
            // Preserve the camera's existing vertex animation and shared animation clock.
            const original = node.material as MeshBasicMaterial;
            const material = original.clone();
            material.color.set("blue"); material.opacity = 1; material.transparent = false;
            material.onBeforeCompile = (shader, renderer) => {
               original.onBeforeCompile(shader, renderer);
               // Keep fine beams continuous in the reduced-resolution mask.
               shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `
                  transformed += (position - laserAxis * dot(position, laserAxis)) * 1.4;
                  #include <project_vertex>`);
            };
            material.customProgramCacheKey = () => `${original.customProgramCacheKey()}-infrared-beam-v3`;
            maskMaterial = material;
         }
         this.sources.set(node, { mesh: node, material: maskMaterial, renderVisible: false, root, laser, originalVisible: node.visible });
      });
      for (const [mesh, entry] of this.sources) if (!present.has(mesh)) {
         if (entry.laser) {
            if (!this.secondaryView) mesh.visible = entry.originalVisible;
            entry.material.dispose();
         }
         this.sources.delete(mesh);
      }
      this.anchors = [...roots].map(root => {
         // Accurate skinned bounds are cached in root space, avoiding a CPU skinning pass every frame.
         const local = new Box3().setFromObject(root, true);
         this.inverse.copy(root.matrixWorld).invert();
         return { root, local: local.applyMatrix4(this.inverse), source: [...this.sources.values()].find(entry => entry.root === root)! };
      });
      for (const [root, label] of this.labels) if (!roots.has(root)) {
         this.annotationScene.remove(label);
         this.labels.delete(root);
      }
   }

   private visible(entry: Source) {
      for (let node: Object3D | null = entry.mesh; node; node = node.parent) {
         if (!node.visible) return false;
      }
      return true;
   }

   update(renderer: WebGLRenderer, _input: WebGLRenderTarget, delta = 0) {
      // Animation and movement change local transforms before rendering. Resolve the
      // complete hierarchy before capture, independently of pass ordering.
      this.scene.updateMatrixWorld(true);
      this.camera.updateWorldMatrix(true, false);
      this.time += delta;
      if (this.settings.mode === "result") this.resultTime += delta;
      this.scanPhase += delta * this.settings.scanSpeed;
      this.uniforms.get("heatTime")!.value = this.time;
      this.uniforms.get("resultExposure")!.value = renderer.toneMappingExposure;
      if (this.time >= this.nextDiscovery) { this.discover(); this.nextDiscovery = this.time + 0.5; }
      // Start when models are available, so loading never consumes the reveal sequence.
      if (this.settings.mode === "scanning" && this.sources.size > 0) this.scanElapsed += delta;
      const scanActive = this.settings.mode === "scanning" && this.scanElapsed < this.settings.scanDuration;
      for (const entry of this.sources.values()) {
         const { mesh } = entry;
         // Use the acquisition timer for both the original beams and the infrared pass.
         // The camera's parent group keeps flashing until this shared deadline.
         if (entry.laser && !this.secondaryView) mesh.visible = entry.originalVisible && scanActive;
         entry.renderVisible = this.visible(entry) && (!entry.laser || scanActive);
         if (this.settings.mode === "scanning" && entry.root && !entry.laser) {
            entry.renderVisible &&= infraredAcquisition(this.scanElapsed,
               this.detectionRanks.get(entry.root.userData.sceneObjectId) ?? 0,
               this.detectionRanks.size, this.settings.scanDuration);
         }
      }
      if (this.secondaryView) this.viewport.set(this.renderWidth, this.renderHeight);
      else renderer.getSize(this.viewport);
      const reveal = this.settings.mode === "result" ? this.anchors.find(anchor => anchor.root.userData.infraredReveal && anchor.source.renderVisible) : undefined;
      this.uniforms.get("revealRadius")!.value = 0;
      if (reveal) {
         reveal.root.getWorldPosition(this.revealPoint);
         this.revealPoint.y += 0.45;
         this.revealEdge.copy(this.revealPoint).addScaledVector(this.up.setFromMatrixColumn(this.camera.matrixWorld, 1), 1.0);
         this.revealPoint.project(this.camera); this.revealEdge.project(this.camera);
         this.uniforms.get("revealCenter")!.value.set(this.revealPoint.x * .5 + .5, this.revealPoint.y * .5 + .5);
         this.uniforms.get("revealRadius")!.value = Math.abs(this.revealEdge.y - this.revealPoint.y) * .5;
         this.uniforms.get("revealAspect")!.value = this.viewport.x / this.viewport.y;
         this.uniforms.get("revealPixel")!.value = 1 / this.viewport.y;
         this.uniforms.get("revealPhase")!.value = this.resultTime;
      }
      this.labelHeight = 2 / this.camera.projectionMatrix.elements[5] * (40 * 0.91) / this.viewport.y;
      this.updateMarkers();
      const previousTarget = renderer.getRenderTarget(), clear = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha();
      const autoClear = renderer.autoClear, shadowUpdate = renderer.shadowMap.autoUpdate;
      try {
         renderer.shadowMap.autoUpdate = false;
         renderer.setRenderTarget(this.target);
         renderer.setClearColor(this.black, 1);
         renderer.autoClear = true;
         this.renderSources(renderer, this.target, false);
         if (this.settings.mode === "result") {
            this.renderSources(renderer, this.resultTarget, true);
         }
         renderer.setRenderTarget(this.annotationTarget);
         renderer.render(this.annotationScene, this.camera);
      } finally {
         renderer.autoClear = autoClear;
         renderer.shadowMap.autoUpdate = shadowUpdate;
         renderer.setClearColor(clear, alpha);
         renderer.setRenderTarget(previousTarget);
      }
   }

   private renderSources(renderer: WebGLRenderer, target: WebGLRenderTarget, result: boolean) {
      const scene = this.scene, camera = this.camera;
      const background = scene.background, environment = scene.environment, fog = scene.fog, override = scene.overrideMaterial;
      const cameraLayers = camera.layers.mask;
      const originals = [...this.sources.values()].map(entry => ({
         entry, material: entry.mesh.material, layers: entry.mesh.layers.mask,
         visible: entry.mesh.visible, frustumCulled: entry.mesh.frustumCulled,
      }));
      try {
         scene.add(this.entityLights);
         scene.background = this.black; scene.environment = null; scene.fog = null; scene.overrideMaterial = null;
         camera.layers.set(INFRARED_LAYER);
         this.entityLights.visible = result;
         for (const { entry } of originals) {
            entry.mesh.layers.set(INFRARED_LAYER);
            entry.mesh.visible = entry.renderVisible && (!result || !entry.laser);
            entry.mesh.frustumCulled = false;
            if (!result) entry.mesh.material = entry.material;
         }
         renderer.setRenderTarget(target);
         renderer.render(scene, camera);
      } finally {
         for (const { entry, material, layers, visible, frustumCulled } of originals) {
            entry.mesh.material = material; entry.mesh.layers.mask = layers;
            entry.mesh.visible = visible; entry.mesh.frustumCulled = frustumCulled;
         }
         this.entityLights.visible = false;
         this.entityLights.removeFromParent();
         camera.layers.mask = cameraLayers;
         scene.background = background; scene.environment = environment; scene.fog = fog; scene.overrideMaterial = override;
      }
   }

   private label(root: Object3D, inside: boolean) {
      let sprite = this.labels.get(root);
      const text = this.classifications?.get(root.userData.sceneObjectId) ?? "ave";
      const status = text === "humano" ? "human" : inside ? "inside" : "outside";
      const encodedRed = status === "human" ? 255 : status === "inside" ? 0 : 128;
      const key = `${text}-${status}`;
      let material = this.labelMaterials.get(key);
      if (!material) {
         const canvas = document.createElement("canvas");
         canvas.width = 656; canvas.height = 160;
         const context = canvas.getContext("2d")!;
         // Red in the cyan icon/border encodes inside (0), outside (0.5), or human (1).
         // The blue backing and magenta white-text encoding remain independent of status.
         context.beginPath();
         context.roundRect(2, 2, 652, 156, 24);
         context.fillStyle = "rgba(0, 0, 255, 0.45)";
         context.fill();
         context.strokeStyle = `rgba(${encodedRed}, 255, 255, 0.4)`;
         context.lineWidth = 4;
         context.stroke();
         const title = text === "humano" ? "Humano" : "Ave";
         const fontFamily = getComputedStyle(document.body).fontFamily;
         context.font = `400 56px ${fontFamily}`;
         const contentWidth = 80 + 32 + context.measureText(title).width;
         const start = (656 - contentWidth) / 2;
         context.save();
         context.translate(start + 40, 80);
         context.scale(1.3, 1.3);
         context.translate(-62, -56);
         context.strokeStyle = `rgb(${encodedRed}, 255, 255)`;
         context.lineWidth = 6;
         context.lineCap = "round";
         context.lineJoin = "round";
         context.beginPath();
         if (text === "humano") {
            context.arc(62, 40, 10, 0, Math.PI * 2);
            context.moveTo(42, 80);
            context.bezierCurveTo(42, 55, 82, 55, 82, 80);
         } else {
            context.moveTo(39, 65);
            context.bezierCurveTo(48, 85, 78, 77, 78, 51);
            context.bezierCurveTo(78, 30, 58, 35, 58, 50);
            context.lineTo(39, 45);
            context.moveTo(78, 43); context.lineTo(89, 48); context.lineTo(78, 52);
            context.moveTo(57, 76); context.lineTo(54, 86);
         }
         context.stroke();
         context.restore();
         context.textAlign = "left"; context.textBaseline = "middle";
         context.fillStyle = "magenta";
         context.fillText(title, start + 112, 82);
         material = new SpriteMaterial({ map: new CanvasTexture(canvas), transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
         this.labelMaterials.set(key, material);
      }
      if (sprite) { sprite.material = material; return sprite; }
      sprite = new Sprite(material);
      sprite.renderOrder = 11;
      this.annotationScene.add(sprite);
      this.labels.set(root, sprite);
      return sprite;
   }

   private updateMarkers() {
      this.right.setFromMatrixColumn(this.camera.matrixWorld, 0);
      this.up.setFromMatrixColumn(this.camera.matrixWorld, 1);
      const points: number[] = [];
      const colors: number[] = [];
      const compact = this.secondaryView && this.settings.mode === "result";
      const labelSpots: Vector3[] = [];
      const anchors = compact ? [...this.anchors].sort((a, b) =>
         Number(Boolean(b.root.userData.infraredReveal)) - Number(Boolean(a.root.userData.infraredReveal))) : this.anchors;
      let encodedRed = 0;
      const segment = (a: Vector3, b: Vector3, thickness: number) => {
         const normal = b.clone().sub(a).normalize();
         const x = normal.dot(this.right), y = normal.dot(this.up);
         const offset = this.right.clone().multiplyScalar(-y).addScaledVector(this.up, x).multiplyScalar(thickness / 2);
         const p = a.clone().add(offset), q = a.clone().sub(offset), r = b.clone().add(offset), s = b.clone().sub(offset);
         points.push(...p.toArray(), ...q.toArray(), ...r.toArray(), ...r.toArray(), ...q.toArray(), ...s.toArray());
         for (let i = 0; i < 6; i++) colors.push(encodedRed, 1, 1);
      };
      for (const anchor of anchors) {
         const existingLabel = this.labels.get(anchor.root);
         if (existingLabel) existingLabel.visible = false;
         if (!anchor.source.renderVisible) continue;
         const box = anchor.local.clone().applyMatrix4(anchor.root.matrixWorld);
         if (box.isEmpty()) continue;
         const center = box.getCenter(this.point);
         center.y = box.max.y + 0.3 + Math.sin(this.time * 2.8) * 0.07;
         const size = Math.max(0.09, Math.min(0.2, (box.max.y - box.min.y) * 0.22));
         if (this.settings.mode === "result") {
            const inside = insideCorral(center.x, center.z, this.corrals);
            encodedRed = this.classifications?.get(anchor.root.userData.sceneObjectId) === "humano" ? 1 : inside ? 0 : 0.5;
            const depth = this.camera.projectionMatrix.elements[15] === 0
               ? -center.clone().applyMatrix4(this.camera.matrixWorldInverse).z : 1;
            if (depth <= 0) continue;
            const height = this.labelHeight * depth * (compact ? .55 : 1);
            const pointer = height * 0.12;
            const tip = center.clone().addScaledVector(this.up, -pointer);
            segment(center.clone().addScaledVector(this.right, -pointer).addScaledVector(this.up, pointer * 0.4), tip, pointer * 0.35);
            segment(tip, center.clone().addScaledVector(this.right, pointer).addScaledVector(this.up, pointer * 0.4), pointer * 0.35);
            const position = center.clone().addScaledVector(this.up, height * 0.65);
            if (compact) {
               const projected = position.clone().project(this.camera);
               const halfHeight = 40 * .91 * .55 / this.viewport.y;
               const halfWidth = halfHeight * 4.1 * this.viewport.y / this.viewport.x;
               if (Math.abs(projected.x) + halfWidth > 1 || Math.abs(projected.y) + halfHeight > 1 || Math.abs(projected.z) > 1 ||
                  labelSpots.some(spot => Math.abs(spot.x - projected.x) < 2 * halfWidth && Math.abs(spot.y - projected.y) < 2 * halfHeight)) continue;
               labelSpots.push(projected);
            }
            const label = this.label(anchor.root, inside);
            label.visible = true;
            label.scale.set(height * 4.1, height, 1);
            label.position.copy(position);
         } else {
            // Stable per-entity randomness avoids React updates or flickering RNG each frame.
            const id = String(anchor.root.userData.sceneObjectId);
            let hash = [...id].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7);
            // Avalanche sequential IDs so neighboring animals do not share a detection phase.
            hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
            hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
            hash = (hash ^ (hash >>> 16)) >>> 0;
            const phase = (this.scanPhase + (hash % 997) / 997 * 1.2) % 1.2;
            if (phase > 0.82) continue;
            const radius = Math.max(0.045, size * 0.32) * Math.min(1, phase / 0.06);
            for (let i = 0; i < 12; i++) {
               const a = i * Math.PI / 6, b = (i + 1) * Math.PI / 6;
               points.push(...center.toArray(),
                  ...center.clone().addScaledVector(this.right, Math.cos(a) * radius).addScaledVector(this.up, Math.sin(a) * radius).toArray(),
                  ...center.clone().addScaledVector(this.right, Math.cos(b) * radius).addScaledVector(this.up, Math.sin(b) * radius).toArray());
               for (let vertex = 0; vertex < 3; vertex++) colors.push(0, 1, 1);
            }
         }
      }
      let attribute = this.markerGeometry.getAttribute("position");
      if (!attribute || attribute.count * 3 < points.length) {
         this.markerGeometry.dispose();
         attribute = new Float32BufferAttribute(new Float32Array(Math.max(36, points.length)), 3);
         this.markerGeometry.setAttribute("position", attribute);
         this.markerGeometry.setAttribute("color", new Float32BufferAttribute(new Float32Array(Math.max(36, points.length)), 3));
      }
      (attribute.array as Float32Array).set(points);
      attribute.needsUpdate = true;
      const colorAttribute = this.markerGeometry.getAttribute("color");
      (colorAttribute.array as Float32Array).set(colors);
      colorAttribute.needsUpdate = true;
      this.markerGeometry.setDrawRange(0, points.length / 3);
   }

   dispose() {
      this.target.dispose(); this.annotationTarget.dispose(); this.resultTarget.dispose(); this.thermal.dispose();
      this.markerGeometry.dispose(); this.markerMaterial.dispose();
      for (const entry of this.sources.values()) {
         if (entry.laser) {
            if (!this.secondaryView) entry.mesh.visible = entry.originalVisible;
            entry.material.dispose();
         }
      }
      this.sources.clear(); this.entityLights.removeFromParent(); this.annotationScene.clear();
      this.labelMaterials.forEach(material => { material.map?.dispose(); material.dispose(); });
      this.labels.clear(); this.labelMaterials.clear();
      super.dispose();
   }
}
