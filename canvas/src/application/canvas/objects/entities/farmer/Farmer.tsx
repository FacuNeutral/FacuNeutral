//* @type Component
//* @context Canvas
//* @utility Female farmer loaded from a skinned GLB. Local origin between the feet, facing +X, Y up.

import { useEffect, useMemo, useRef } from "react";
import { useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { LoopOnce, LoopRepeat, MathUtils, Mesh, Vector3, type AnimationAction, type Group, type MeshStandardMaterial, type PointLight } from "three";
import { farmerModelUrl } from "../../../assets/manifest";
import { buildFarmerClips, getHerdingPose } from "./Farmer.clips";
import { findFarmerBone } from "./Farmer.supplyClips";
import { HERDING_WALK_RATE, SACK_FADE_SECONDS, type FarmerProps } from "./Farmer.types";
import { useSurface } from "../../../shared/surface";
import { useFarmerBlink } from "./useFarmerBlink";
import CornSack from "./CornSack";
import { ENTITY_GROWTH } from "../entityScale";

// The replacement GLB is 1 unit tall and already faces +X, matching the entity contract.
const MODEL_HEIGHT = 2.3;
const MODEL_YAW = 0;
const TABLET_BRIGHTNESS = 1.4;

export default function Farmer({ id = "farmer", position = [0, 0, 0], rotationY = 0, scale = ENTITY_GROWTH * 0.85, animation = "idle", herdingSeconds = 1, walkRate = 1, interactionTime, surface, onSelect }: FarmerProps) {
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
   const tablet = useRef<Group>(null);
   const tabletScreen = useRef<MeshStandardMaterial>(null);
   const tabletLight = useRef<PointLight>(null);
   const reducedMotion = useMemo(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)"), []);
   const grip = useMemo(() => ({
      left: findFarmerBone(model, "LeftHand"), right: findFarmerBone(model, "RightHand"),
      tabletPalm: findFarmerBone(model, "RightHandMiddle1"),
      center: new Vector3(), other: new Vector3(), tabletOffset: new Vector3(),
   }), [model]);
   useSurface(model, surface);
   const clips = useMemo(() => buildFarmerClips(scene, animations), [scene, animations]);
   const herdingPose = useMemo(() => getHerdingPose(model, clips.find((clip) => clip.name === "herding")!), [model, clips]);
   const { actions, mixer } = useAnimations(clips, group);
   const greeting = useRef<AnimationAction | null>(null);
   const herdingElapsed = useRef(0);
   const baseAnimation = animation === "herding" ? "walk" : animation;
   const showSack = animation === "carry" || animation === "carry-walk" || animation === "pour-corn";
   useFarmerBlink(model);

   useEffect(() => {
      const action = actions[baseAnimation];
      if (action) {
         const interaction = baseAnimation === "pour-corn" || baseAnimation === "press-water";
         action.clampWhenFinished = interaction;
         action.reset().setLoop(interaction ? LoopOnce : LoopRepeat, interaction ? 1 : Infinity);
         if (!interaction) action.fadeIn(0.2);
         action.play();
         if (baseAnimation === "walk" || baseAnimation === "carry-walk") {
            action.setEffectiveTimeScale(walkRate);
         }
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
   }, [actions, baseAnimation, mixer, walkRate]);

   useEffect(() => {
      if (animation !== "herding" || herdingSeconds <= 0) return;
      const walk = actions.walk;
      herdingElapsed.current = 0;
      walk?.setEffectiveTimeScale(HERDING_WALK_RATE);
      return () => {
         walk?.setEffectiveTimeScale(1);
         if (herdingElapsed.current > 0) {
            for (const { bone, walkRotation } of herdingPose) bone.quaternion.copy(walkRotation);
         }
      };
   }, [actions, animation, herdingPose, herdingSeconds]);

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

   useFrame(({ clock }) => {
      if (baseAnimation === "pour-corn" || baseAnimation === "press-water") {
         const time = interactionTime?.();
         const action = actions[baseAnimation];
         if (action && time !== undefined) {
            action.paused = true;
            action.time = Math.min(time, action.getClip().duration);
            mixer.update(0);
         }
      }
      if ((!sack.current && !tablet.current) || !group.current) return;
      if (tablet.current) {
         grip.tabletPalm.getWorldPosition(grip.other);
         tablet.current.position.copy(group.current.worldToLocal(grip.other));
         // Keep the back of the tablet against the palm and the screen facing the reader.
         tablet.current.position.add(grip.tabletOffset.set(-.015, .025, -.09).applyQuaternion(tablet.current.quaternion));
         const glow = reducedMotion && reducedMotion.matches ? .5 : .5 + .5 * Math.sin(clock.elapsedTime * Math.PI / 2);
         if (tabletScreen.current) tabletScreen.current.emissiveIntensity = TABLET_BRIGHTNESS * (.16 + glow * .2);
         if (tabletLight.current) tabletLight.current.intensity = TABLET_BRIGHTNESS * (.035 + glow * .055);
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
            {animation === "tablet" && <group ref={tablet} name="tablet" rotation={[0, -.15, .92]}>
               <mesh castShadow>
                  <boxGeometry args={[.155, .019, .225]} />
                  <meshStandardMaterial color="#313735" roughness={.55} metalness={.25} />
               </mesh>
               <mesh position={[0, .01, 0]}>
                  <boxGeometry args={[.137, .004, .207]} />
                  <meshStandardMaterial ref={tabletScreen} color="#dec5a3" emissive="#ffab50" emissiveIntensity={TABLET_BRIGHTNESS * .26} roughness={.3} />
               </mesh>
               <pointLight ref={tabletLight} position={[0, .06, 0]} color="#ffb45e" intensity={TABLET_BRIGHTNESS * .0625} distance={1.05} />
               <mesh position={[-.036, .013, 0]}>
                  <boxGeometry args={[.034, .002, .18]} />
                  <meshStandardMaterial color="#214955" />
               </mesh>
               <mesh position={[.022, .013, -.047]}>
                  <boxGeometry args={[.064, .002, .07]} />
                  <meshStandardMaterial color="#eab265" />
               </mesh>
               <mesh position={[.022, .013, .047]}>
                  <boxGeometry args={[.064, .002, .07]} />
                  <meshStandardMaterial color="#7bc2d2" />
               </mesh>
            </group>}
            {showSack && <group ref={sack} name="burlap-corn-sack"><CornSack /></group>}
         </group>
      </group>
   );
}

useGLTF.preload(farmerModelUrl);
