//* @type Component
//* @context Canvas
//* @utility Female farmer loaded from a skinned GLB. Local origin between the feet, facing +X, Y up.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAnimations, useGLTF } from "@react-three/drei";
import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Color, LoopOnce, LoopRepeat, MathUtils, Mesh, ShaderChunk, Vector3, type AnimationAction, type Group, type MeshStandardMaterial, type PointLight } from "three";
import { farmerModelUrl } from "../../../assets/manifest";
import { buildFarmerClips, getHerdingPose } from "./Farmer.clips";
import { findFarmerBone, TABLET_PALM_OFFSET, TABLET_ROTATION } from "./Farmer.supplyClips";
import { HERDING_WALK_RATE, SACK_FADE_SECONDS, type FarmerProps } from "./Farmer.types";
import { dashboardTexture } from "../../../shared/dashboardTexture";
import { useSurface } from "../../../shared/surface";
import { useFarmerBlink } from "./useFarmerBlink";
import Chicken from "../chicken/Chicken";
import CornSack from "./CornSack";
import { ENTITY_GROWTH } from "../entityScale";

// The replacement GLB is 1 unit tall and already faces +X, matching the entity contract.
const MODEL_HEIGHT = 2.3;
const MODEL_YAW = 0;
const TABLET_BRIGHTNESS = 1.4;

export default function Farmer({ id = "farmer", position = [0, 0, 0], rotationY = 0, scale = ENTITY_GROWTH * 0.85, animation = "idle", poseCycle = 0, herdingSeconds = 1, walkRate = 1, herdingWalkRate = HERDING_WALK_RATE, interactionTime, surface, tabletScreenId = "system", tabletLightColor = "#e6f2ff", keepTabletLightMounted = false, onSelect }: FarmerProps) {
   const { scene, animations } = useGLTF(farmerModelUrl);
   const model = useMemo(() => {
      const root = clone(scene);
      root.traverse((o) => {
         if (!(o instanceof Mesh)) return;
         o.castShadow = o.receiveShadow = true;
         // Preserve the GLB's authored colors and PBR finish; clone for per-instance effects.
         o.material = Array.isArray(o.material)
            ? o.material.map((material) => material.clone())
            : o.material.clone();
      });
      return root;
   }, [scene]);
   const group = useRef<Group>(null);
   const sack = useRef<Group>(null);
   const heldChicken = useRef<Group>(null);
   const tablet = useRef<Group>(null);
   const lightScene = useThree(state => state.scene);
   const lightOffset = useMemo(() => new Vector3(0, .06, 0), []);
   const reading = animation === "tablet" || animation === "tablet-standing" || animation === "tablet-walk";
   const dashboard = reading ? dashboardTexture(tabletScreenId) : undefined;
   const tabletScreen = useRef<MeshStandardMaterial>(null);
   const tabletLight = useRef<PointLight>(null);
   const [initialTabletLightColor] = useState(tabletLightColor);
   const tabletLightTint = useMemo(() => new Color(tabletLightColor), [tabletLightColor]);
   const tabletLightPosition = useMemo(() => ({ value: new Vector3(1e6, 1e6, 1e6) }), []);
   const configureTabletScreen = useMemo(() => (shader: { uniforms: Record<string, { value: unknown }>; fragmentShader: string }) => {
      shader.uniforms.tabletLightPosition = tabletLightPosition;
      const lights = ShaderChunk.lights_fragment_begin.replace(
         "getPointLightInfo( pointLight, geometryPosition, directLight );",
         "getPointLightInfo( pointLight, geometryPosition, directLight );\n      if ( distance( pointLight.position, tabletLightPosition ) < 0.001 ) directLight.color *= 0.15;",
      );
      shader.fragmentShader = shader.fragmentShader.replace("void main() {", "uniform vec3 tabletLightPosition;\nvoid main() {")
         .replace("#include <lights_fragment_begin>", lights);
   }, [tabletLightPosition]);
   const reducedMotion = useMemo(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)"), []);
   const grip = useMemo(() => ({
      left: findFarmerBone(model, "LeftHand"), right: findFarmerBone(model, "RightHand"),
      tabletPalm: findFarmerBone(model, "RightHandMiddle1"),
      center: new Vector3(), other: new Vector3(),
   }), [model]);
   useSurface(model, surface);
   const clips = useMemo(() => buildFarmerClips(scene, animations), [scene, animations]);
   const herdingPose = useMemo(() => getHerdingPose(model, clips.find((clip) => clip.name === "herding")!), [model, clips]);
   const { actions, mixer } = useAnimations(clips, group);
   const greeting = useRef<AnimationAction | null>(null);
   const appliedPoseCycle = useRef<number>(undefined);
   const herdingElapsed = useRef(0);
   const baseAnimation = animation === "herding" ? "walk" : animation;
   const showSack = animation === "carry" || animation === "carry-walk" || animation === "pour-corn";
   useFarmerBlink(model);

   useLayoutEffect(() => {
      const snap = appliedPoseCycle.current !== poseCycle;
      appliedPoseCycle.current = poseCycle;
      if (snap) mixer.stopAllAction();
      const action = actions[baseAnimation];
      if (action) {
         const interaction = baseAnimation === "pour-corn" || baseAnimation === "press-water";
         action.clampWhenFinished = interaction;
         action.reset().setLoop(interaction ? LoopOnce : LoopRepeat, interaction ? 1 : Infinity);
         if (!snap && !interaction) action.fadeIn(0.2);
         action.play();
         if (baseAnimation === "walk" || baseAnimation === "carry-walk" || baseAnimation === "hold-chicken-walk") {
            action.setEffectiveTimeScale(walkRate);
         }
         if (snap) mixer.update(0);
      }
      const finishGreeting = (event: { action: AnimationAction }) => {
         if (event.action !== greeting.current) return;
         greeting.current = null;
         event.action.fadeOut(0.2);
         action?.reset().fadeIn(0.2).play();
      };
      mixer.addEventListener("finished", finishGreeting);
      return () => {
         mixer.removeEventListener("finished", finishGreeting);
         greeting.current?.fadeOut(0.2);
         greeting.current = null;
         action?.fadeOut(0.2);
      };
   }, [actions, baseAnimation, mixer, poseCycle, walkRate]);

   useEffect(() => {
      if (animation !== "herding" || herdingSeconds <= 0) return;
      const walk = actions.walk;
      herdingElapsed.current = 0;
      walk?.setEffectiveTimeScale(herdingWalkRate);
      return () => {
         walk?.setEffectiveTimeScale(1);
         if (herdingElapsed.current > 0) {
            for (const { bone, walkRotation } of herdingPose) bone.quaternion.copy(walkRotation);
         }
      };
   }, [actions, animation, herdingPose, herdingSeconds, herdingWalkRate]);

   useFrame(() => {
      if (animation !== "herding" || herdingElapsed.current <= 0 || herdingElapsed.current >= herdingSeconds) return;
      for (const { bone, walkRotation } of herdingPose) bone.quaternion.copy(walkRotation);
   }, -.1);

   // Blend the arms after the mixer writes the current walk pose.
   useFrame((_, delta) => {
      if (animation !== "herding" || herdingElapsed.current >= herdingSeconds) return;
      herdingElapsed.current += delta;
      const progress = Math.min(1, herdingElapsed.current / herdingSeconds);
      const lift = Math.sin(Math.PI * progress) ** 2;
      for (const { bone, rotation, walkRotation } of herdingPose) {
         walkRotation.copy(bone.quaternion);
         bone.quaternion.slerp(rotation, lift);
      }
      if (progress === 1) actions.walk?.setEffectiveTimeScale(1);
   });

   useFrame(({ clock, camera }, delta) => {
      if (keepTabletLightMounted && tabletLight.current) tabletLight.current.intensity = 0;
      if (baseAnimation === "pour-corn" || baseAnimation === "press-water") {
         const time = interactionTime?.();
         const action = actions[baseAnimation];
         if (action && time !== undefined) {
            action.paused = true;
            action.time = Math.min(time, action.getClip().duration);
            mixer.update(0);
         }
      }
      if (heldChicken.current && group.current) {
         grip.right.getWorldPosition(grip.other);
         grip.left.getWorldPosition(grip.center);
         heldChicken.current.position.copy(group.current.worldToLocal(grip.center.lerp(grip.other, .5)));
         heldChicken.current.position.y -= .07;
      }
      if ((!sack.current && !tablet.current) || !group.current) return;
      if (tablet.current) {
         grip.tabletPalm.getWorldPosition(grip.other);
         tablet.current.position.copy(group.current.worldToLocal(grip.other));
         // Keep the back of the tablet against the palm and the screen facing the reader.
         tablet.current.position.add(TABLET_PALM_OFFSET);
         const glow = reducedMotion && reducedMotion.matches ? .5 : .5 + .5 * Math.sin(clock.elapsedTime * Math.PI / 2);
         if (tabletScreen.current) tabletScreen.current.emissiveIntensity = TABLET_BRIGHTNESS * (.16 + glow * .2);
         if (tabletLight.current) {
            let visible = true;
            if (keepTabletLightMounted) {
               for (let parent = tablet.current.parent; parent; parent = parent.parent) visible &&= parent.visible;
               tabletLight.current.position.copy(tablet.current.localToWorld(grip.other.copy(lightOffset)));
            }
            tabletLight.current.intensity = visible ? TABLET_BRIGHTNESS * (.035 + glow * .055) : 0;
            tabletLight.current.color.lerp(tabletLightTint, 1 - Math.exp(-delta * 2));
            tabletLight.current.getWorldPosition(tabletLightPosition.value).applyMatrix4(camera.matrixWorldInverse);
         }
      }
      if (!sack.current) return;
      grip.right.getWorldPosition(grip.other);
      grip.left.getWorldPosition(grip.center);
      group.current.worldToLocal(grip.center.lerp(grip.other, .5));
      const time = actions["pour-corn"]?.time ?? 0;
      const fade = animation === "pour-corn" ? MathUtils.smoothstep(time, .05, SACK_FADE_SECONDS * .68) : 0;
      sack.current.position.copy(grip.center);
      sack.current.position.x += .005;
      sack.current.position.y -= .025;
      sack.current.rotation.z = -.16;
      sack.current.visible = fade < 1;
      sack.current.traverse(object => {
         if (!(object instanceof Mesh) || Array.isArray(object.material)) return;
         object.material.opacity = 1 - fade;
         object.castShadow = fade < .5;
      });
   });

   return (
      <group name={id} position={position} rotation={[0, rotationY, 0]} scale={scale} onClick={(event) => {
         if (event.button === 0 && event.delta <= 4 && animation === "idle" && !greeting.current) {
            const wave = actions.wave;
            if (wave) {
               greeting.current = wave;
               actions.idle?.fadeOut(0.2);
               wave.clampWhenFinished = true;
               wave.reset().setLoop(LoopOnce, 1).fadeIn(0.2).play();
            }
         }
         if (onSelect) {
            event.stopPropagation();
            onSelect(id);
         }
      }}>
         <group ref={group} rotation={[0, MODEL_YAW, 0]} scale={MODEL_HEIGHT}>
            <primitive object={model} />
            {dashboard && <group ref={tablet} name="tablet" rotation={TABLET_ROTATION}>
               <mesh castShadow>
                  <boxGeometry args={[.155, .019, .225]} />
                  <meshStandardMaterial color="#313735" roughness={.55} metalness={.25} />
               </mesh>
               {/* Align the top of the screenshot with the raised edge without rotating the shared texture. */}
               <mesh position={[0, .012, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
                  <planeGeometry args={[.207, .137]} />
                  <meshStandardMaterial ref={tabletScreen} color="#ffffff" map={dashboard} emissive="#a5fff0" emissiveMap={dashboard} emissiveIntensity={TABLET_BRIGHTNESS * .26} roughness={.8} onBeforeCompile={configureTabletScreen} />
               </mesh>
               {!keepTabletLightMounted && <pointLight ref={tabletLight} position={lightOffset} color={initialTabletLightColor} intensity={TABLET_BRIGHTNESS * .0625} distance={1.05} />}
            </group>}
            {keepTabletLightMounted && createPortal(<pointLight ref={tabletLight} color={initialTabletLightColor} intensity={0} distance={1.05} />, lightScene)}
            {(animation === "hold-chicken" || animation === "hold-chicken-walk") && <group ref={heldChicken} name="held-white-hen"><Chicken scale={.29} variant="white" animation="idle" rotationY={Math.PI / 2} /></group>}
            {showSack && <group ref={sack} name="burlap-corn-sack"><CornSack /></group>}
         </group>
      </group>
   );
}

useGLTF.preload(farmerModelUrl);
