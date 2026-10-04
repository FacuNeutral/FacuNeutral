//* @type Helper
//* @context Canvas
//* @utility Builds the farmer clips from the GLB: renames them, makes walk in place and derives a looping run clip.

import { AnimationClip, AnimationMixer, Object3D, PropertyBinding, Quaternion, QuaternionKeyframeTrack, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { FarmerAnimation } from "./Farmer.types";

const RUN_SPEED = 1.7;
const ARM_SWING = 0.9;
const ELBOW_BEND = -1.2;
const SAMPLES = 24;
const X_AXIS = new Vector3(1, 0, 0);
const Z_AXIS = new Vector3(0, 0, 1);
const WAIT_ARM_SPREAD = 0.1;

const nodeOf = (trackName: string) => trackName.slice(0, trackName.lastIndexOf("."));
const findTrack = (clip: AnimationClip, bone: string, property: string) =>
   clip.tracks.find((t) => t.name.endsWith(`.${property}`) && nodeOf(t.name).endsWith(bone) && !(bone === "Arm" && nodeOf(t.name).endsWith("ForeArm")));

/** Copy of the clip where the hips keep their start X/Z, so the loop ends where it begins. */
function inPlace(clip: AnimationClip, name: FarmerAnimation, speed = 1): AnimationClip {
   const result = clip.clone();
   result.name = name;
   for (const track of result.tracks) {
      if (nodeOf(track.name).endsWith("Hips") && track.name.endsWith(".position")) {
         const v = track.values;
         for (let i = 3; i < v.length; i += 3) {
            v[i] = v[0];
            v[i + 2] = v[2];
         }
      }
      if (speed !== 1) track.times = track.times.map((t) => t / speed);
   }
   result.resetDuration();
   return result;
}

/** Time (in the walk clip) at which the left foot is furthest forward (+Z in model space). */
function leftFootForwardTime(model: Object3D, walk: AnimationClip) {
   const root = clone(model);
   const foot = PropertyBinding.findNode(root, nodeOf(findTrack(walk, "LeftFoot", "quaternion")!.name)) as Object3D;
   const mixer = new AnimationMixer(root);
   mixer.clipAction(walk).play();
   let best = 0;
   let bestZ = -Infinity;
   const steps = 48;
   for (let i = 0; i < steps; i++) {
      mixer.setTime((walk.duration * i) / steps);
      root.updateMatrixWorld(true);
      const z = foot.getWorldPosition(new Vector3()).z - root.getWorldPosition(new Vector3()).z;
      if (z > bestZ) [bestZ, best] = [z, (walk.duration * i) / steps];
   }
   return best;
}

/** Quaternion track rotating `bone` around the model's side axis (swing forward/back), starting from its rest pose. */
function swingTrack(root: Object3D, trackName: string, angleAt: (phase: number) => number, duration: number) {
   const bone = PropertyBinding.findNode(root, nodeOf(trackName)) as Object3D;
   const parentWorld = bone.parent!.getWorldQuaternion(new Quaternion());
   const rest = bone.quaternion.clone();
   const times: number[] = [];
   const values: number[] = [];
   const q = new Quaternion();
   for (let i = 0; i <= SAMPLES; i++) {
      const phase = (i % SAMPLES) / SAMPLES;
      const world = new Quaternion().setFromAxisAngle(X_AXIS, angleAt(phase));
      q.copy(parentWorld).invert().multiply(world).multiply(parentWorld).multiply(rest);
      times.push((duration * i) / SAMPLES);
      values.push(q.x, q.y, q.z, q.w);
   }
   return new QuaternionKeyframeTrack(trackName, times, values);
}

function buildRun(model: Object3D, walk: AnimationClip): AnimationClip {
   const run = inPlace(walk, "run", RUN_SPEED);
   const forwardAt = leftFootForwardTime(model, walk) / walk.duration;
   const root = clone(model);
   root.updateMatrixWorld(true);

   // Left arm is furthest back when the left foot is furthest forward; the right arm does the opposite.
   const armAngle = (side: 1 | -1) => (phase: number) => side * ARM_SWING * Math.cos(2 * Math.PI * (phase - forwardAt));
   const bend = () => ELBOW_BEND;
   const swing = (bone: string, side: "Left" | "Right", angle: (p: number) => number) => {
      const track = findTrack(run, `${side}${bone}`, "quaternion")!;
      run.tracks[run.tracks.indexOf(track)] = swingTrack(root, track.name, angle, run.duration);
   };
   swing("Arm", "Left", armAngle(1));
   swing("Arm", "Right", armAngle(-1));
   swing("ForeArm", "Left", bend);
   swing("ForeArm", "Right", bend);
   return run;
}

/** Opens the left upper arm sideways (model space) so the hand rests on the hip instead of sinking into the leg. */
function spreadLeftArm(model: Object3D, wait: AnimationClip): AnimationClip {
   const result = wait.clone();
   const root = clone(model);
   const mixer = new AnimationMixer(root);
   mixer.clipAction(wait).play();
   const index = result.tracks.findIndex((t) => t.name.endsWith(".quaternion") && nodeOf(t.name).endsWith("LeftArm"));
   const track = result.tracks[index];
   const bone = PropertyBinding.findNode(root, nodeOf(track.name)) as Object3D;
   // The left side of the character is +X, so a positive turn around Z swings its arm outward.
   const spread = new Quaternion().setFromAxisAngle(Z_AXIS, WAIT_ARM_SPREAD);
   const values = Array.from(track.values);
   const local = new Quaternion();
   const parentWorld = new Quaternion();
   track.times.forEach((time, i) => {
      mixer.setTime(time);
      root.updateMatrixWorld(true);
      bone.parent!.getWorldQuaternion(parentWorld);
      local.fromArray(values, i * 4);
      local.premultiply(parentWorld.clone().invert().multiply(spread).multiply(parentWorld));
      local.toArray(values, i * 4);
   });
   result.tracks[index] = new QuaternionKeyframeTrack(track.name, Array.from(track.times), values);
   return result;
}

const ARM_CHAIN = ["Arm", "ForeArm", "Hand"] as const;
// Mirrors a rotation across the character's left/right plane (X = 0).
const mirrored = (q: Quaternion) => new Quaternion(q.x, -q.y, -q.z, q.w);

/** Rebuilds the right arm chain as the mirror image of the left one, so both hands rest on the hips. */
function mirrorLeftArm(model: Object3D, wait: AnimationClip): AnimationClip {
   const result = wait.clone();
   const root = clone(model);
   const bones = (side: "Left" | "Right") =>
      ARM_CHAIN.map((name) => {
         let found: Object3D | undefined;
         root.traverse((o) => {
            if (o.name.replace("mixamorig:", "").replace("mixamorig", "") === `${side}${name}`) found = o;
         });
         return found as Object3D;
      });
   const left = bones("Left");
   const right = bones("Right");
   root.updateMatrixWorld(true);
   const rootInverse = root.getWorldQuaternion(new Quaternion()).invert();
   const worldOf = (o: Object3D) => rootInverse.clone().multiply(o.getWorldQuaternion(new Quaternion()));
   // Constant offset between the mirrored left rest pose and the right rest pose.
   const offsets = ARM_CHAIN.map((_, i) => mirrored(worldOf(left[i])).invert().multiply(worldOf(right[i])));
   const mixer = new AnimationMixer(root);
   mixer.clipAction(wait).play();

   ARM_CHAIN.forEach((name, chainIndex) => {
      const index = result.tracks.findIndex((t) => t.name.endsWith(".quaternion") && nodeOf(t.name).endsWith(`Right${name}`) && !(name === "Arm" && nodeOf(t.name).endsWith("ForeArm")));
      const track = result.tracks[index];
      const values = Array.from(track.values);
      track.times.forEach((time, i) => {
         mixer.setTime(time);
         root.updateMatrixWorld(true);
         let parentWorld = worldOf(right[0].parent!);
         let local = new Quaternion();
         for (let c = 0; c <= chainIndex; c++) {
            const desired = mirrored(worldOf(left[c])).multiply(offsets[c]);
            local = parentWorld.clone().invert().multiply(desired);
            parentWorld = desired;
         }
         local.toArray(values, i * 4);
      });
      result.tracks[index] = new QuaternionKeyframeTrack(track.name, Array.from(track.times), values);
   });
   return result;
}
export function buildFarmerClips(model: Object3D, source: AnimationClip[]): AnimationClip[] {
   const walk = source.find((c) => c.name === "walk")!;
   const wait = source.find((c) => c.name === "wait")!;
   const shoo = source.find((c) => c !== walk && c !== wait)!;
   const renamed = (clip: AnimationClip, name: FarmerAnimation) => {
      const copy = clip.clone();
      copy.name = name;
      return copy;
   };
   return [mirrorLeftArm(model, spreadLeftArm(model, renamed(wait, "wait"))), inPlace(walk, "walk"), buildRun(model, walk), renamed(shoo, "shoo")];
}
