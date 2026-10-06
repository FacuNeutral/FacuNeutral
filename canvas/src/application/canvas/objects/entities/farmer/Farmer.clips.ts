//* @type Helper
//* @context Canvas
//* @utility Builds the farmer clips from the GLB, including in-place locomotion, building and a long jump with landing recovery.

import { AnimationClip, AnimationMixer, Object3D, PropertyBinding, Quaternion, QuaternionKeyframeTrack, SkinnedMesh, Vector3, VectorKeyframeTrack } from "three";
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
const BUILD_DURATION = 7;
const BUILD_FPS = 30;
// Push weight over time: 0 = hands tying at the waist, 0.6 = arms raised, 1 = shoving forward.
const BUILD_PUSH_KEYS: [number, number][] = [[0, 0], [3.3, 0], [3.9, 0.6], [4.3, 0.6], [4.6, 1], [5, 0.6], [5.4, 0.6], [5.7, 1], [6.1, 0.6], [6.6, 0], [7, 0]];
const smooth = (x: number) => x * x * (3 - 2 * x);
const boneName = (trackName: string) => nodeOf(trackName).replace(/^.*mixamorig:?/, "");

function pushWeight(t: number) {
   for (let i = 1; i < BUILD_PUSH_KEYS.length; i++) {
      const [t1, v1] = BUILD_PUSH_KEYS[i];
      if (t <= t1) {
         const [t0, v0] = BUILD_PUSH_KEYS[i - 1];
         return v0 + (v1 - v0) * smooth((t - t0) / (t1 - t0));
      }
   }
   return 0;
}

/**
 * Looping "build" clip: hands work at the waist as if tying something, then raise and shove it twice to test it.
 * The back stays upright with a slight forward lean. Arms are aimed in model space (+Z forward, +X left, Y up),
 * so it does not depend on the rig's rest orientation; every other bone keeps the "wait" pose.
 */
function buildBuild(model: Object3D, wait: AnimationClip): AnimationClip {
   const root = clone(model);
   // GLTFLoader strips the colon from node names ("mixamorigLeftArm"), so match both spellings.
   const find = (name: string) => {
      let found: Object3D | undefined;
      root.traverse((o) => {
         if (o.name.replace("mixamorig:", "").replace("mixamorig", "") === name) found = o;
      });
      return found as Object3D;
   };
   for (const track of wait.tracks) {
      const bone = PropertyBinding.findNode(root, nodeOf(track.name)) as Object3D | undefined;
      if (!bone) continue;
      if (track.name.endsWith(".quaternion")) bone.quaternion.fromArray(track.values, 0);
      else if (track.name.endsWith(".position")) bone.position.fromArray(track.values, 0);
   }
   root.updateMatrixWorld(true);

   const bones = {
      Spine: find("Spine"), Spine1: find("Spine1"), Spine2: find("Spine2"), Head: find("Head"),
            LeftUpLeg: find("LeftUpLeg"), LeftLeg: find("LeftLeg"), LeftFoot: find("LeftFoot"),
            RightUpLeg: find("RightUpLeg"), RightLeg: find("RightLeg"), RightFoot: find("RightFoot"),      LeftArm: find("LeftArm"), LeftForeArm: find("LeftForeArm"), LeftHand: find("LeftHand"),
      RightArm: find("RightArm"), RightForeArm: find("RightForeArm"), RightHand: find("RightHand"),
   };
   const restLocal = Object.fromEntries(Object.entries(bones).map(([k, b]) => [k, b.quaternion.clone()]));
   const world = new Quaternion();
   const parentWorld = new Quaternion();
   const applyWorld = (bone: Object3D, delta: Quaternion) => {
      bone.getWorldQuaternion(world);
      bone.parent!.getWorldQuaternion(parentWorld);
      bone.quaternion.copy(parentWorld.invert().multiply(delta).multiply(world));
      root.updateMatrixWorld(true);
   };
   const aim = (bone: Object3D, child: Object3D, target: Vector3) => {
      const from = child.getWorldPosition(new Vector3()).sub(bone.getWorldPosition(new Vector3())).normalize();
      applyWorld(bone, new Quaternion().setFromUnitVectors(from, target.normalize()));
   };

   const times: number[] = [];
   const out: Record<string, number[]> = Object.fromEntries(Object.keys(bones).map((k) => [k, []]));
   const frames = BUILD_DURATION * BUILD_FPS;
   for (let f = 0; f <= frames; f++) {
      const t = f / BUILD_FPS;
      const phase = (2 * Math.PI * t) / BUILD_DURATION;
      const push = pushWeight(t);
      const work = 1 - Math.min(1, push * 1.4);
      for (const [k, b] of Object.entries(bones)) b.quaternion.copy(restLocal[k]);
      root.updateMatrixWorld(true);

      const lean = 0.12 + 0.07 * push;
      applyWorld(bones.Spine, new Quaternion().setFromAxisAngle(X_AXIS, lean * 0.4));
      applyWorld(bones.Spine1, new Quaternion().setFromAxisAngle(X_AXIS, lean * 0.35));
      applyWorld(bones.Spine2, new Quaternion().setFromAxisAngle(X_AXIS, lean * 0.25));
      applyWorld(bones.Head, new Quaternion().setFromAxisAngle(X_AXIS, 0.1 * work - lean * 0.6));

      // Minimal knee flexion that deepens slightly on each shove; feet stay flat and shift a little with the weight.
      for (const side of ["Left", "Right"] as const) {
         const s = side === "Left" ? 1 : -1;
         const flex = 0.06 + 0.06 * push;
         const sway = 0.036 *  Math.sin(5 * phase + (s === 1 ? 0 : Math.PI));
         applyWorld(bones[`${side}UpLeg`], new Quaternion().setFromAxisAngle(X_AXIS, -flex));
         applyWorld(bones[`${side}Leg`], new Quaternion().setFromAxisAngle(X_AXIS, 2 * flex));
         applyWorld(bones[`${side}Foot`], new Quaternion().setFromAxisAngle(X_AXIS, -flex + sway * work));
      }

      for (const s of [1, -1]) {
         const side = s === 1 ? "Left" : "Right";
         // Hands alternate: one pulls the knot tight while the other feeds the rope.
         const w = 5 * phase + (s === 1 ? 0 : Math.PI);
         const wobX = 0.14 * work * Math.sin(w);
         const wobY = 0.1 * work * Math.cos(w * 1.5);
         const wobZ = 0.12 * work * Math.cos(w);
         const mix = (a: number, b: number) => a + (b - a) * push;
         const upper = new Vector3(mix(0.2, 0.2) * s, mix(-0.9, -0.45), mix(0.3, 0.85));
         const fore = new Vector3(mix(-0.4, -0.12) * s + wobX, mix(0.05, 0.18) + wobY, mix(0.9, 0.95) + wobZ + 0.12 * Math.sin(Math.PI * Math.min(1, Math.max(0, (push - 0.6) / 0.4))));
         aim(bones[`${side}Arm` as "LeftArm"], bones[`${side}ForeArm` as "LeftForeArm"], upper);
         aim(bones[`${side}ForeArm` as "LeftForeArm"], bones[`${side}Hand` as "LeftHand"], fore);
      }

      times.push(t);
      for (const [k, b] of Object.entries(bones)) out[k].push(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
   }

   const animated = ["Spine", "Spine1", "Spine2", "Head", "LeftArm", "LeftForeArm", "RightArm", "RightForeArm", "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot"];
   const tracks = wait.tracks.map((track) => {
      const name = boneName(track.name);
      if (track.name.endsWith(".quaternion") && animated.includes(name)) return new QuaternionKeyframeTrack(track.name, times, out[name]);
      const hold = track.clone();
      hold.times = new Float32Array([0, BUILD_DURATION]);
      const size = track.getValueSize();
      const first = Array.from(track.values.slice(0, size));
      hold.values = new Float32Array([...first, ...first]) as typeof hold.values;
      return hold;
   });
   return new AnimationClip("build", BUILD_DURATION, tracks);
}

const JUMP_DURATION = 3.0;
const JUMP_FPS = 60;
const JUMP_TAKEOFF = 0.65;
const JUMP_LANDING = 1.65;
const JUMP_HEIGHT = 0.44;

/**
 * In-place long jump with eased arm arcs, upward-facing fingers and sole-based ground contact.
 * After landing, the hands lower smoothly and the entire rig recovers its normal wait pose.
 */
function buildLongJump(model: Object3D, wait: AnimationClip): AnimationClip {
   const root = clone(model);
   const pose = wait.tracks.map((track) => {
      const bone = PropertyBinding.findNode(root, nodeOf(track.name)) as Object3D;
      const size = track.getValueSize();
      if (track.name.endsWith(".quaternion")) bone.quaternion.fromArray(track.values);
      else if (track.name.endsWith(".position")) bone.position.fromArray(track.values);
      return { track, bone, first: Array.from(track.values.slice(0, size)), values: [] as number[] };
   });
   root.updateMatrixWorld(true);
   const find = (name: string) => pose.find(({ track }) => boneName(track.name) === name)!.bone;
   const hips = find("Hips");
   const hipsRest = hips.position.clone();
   const feet = [find("LeftFoot"), find("RightFoot")];
   const footWorld = feet.map((foot) => foot.getWorldQuaternion(new Quaternion()));
   // Use the actual boot vertices, not ankle pivots, to keep tilted toes and heels above the floor.
   const soles: { mesh: SkinnedMesh; indices: number[] }[] = [];
   const vertex = new Vector3();
   const ankleY = Math.min(...feet.map((foot) => foot.getWorldPosition(new Vector3()).y));
   let groundY = Infinity;
   root.traverse((mesh) => {
      if (!(mesh instanceof SkinnedMesh)) return;
      mesh.skeleton.update();
      const indices: number[] = [];
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
         mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
         if (vertex.y <= ankleY) indices.push(i);
         groundY = Math.min(groundY, vertex.y);
      }
      if (indices.length) soles.push({ mesh, indices });
   });
   const soleHeight = () => {
      let lowest = Infinity;
      for (const { mesh, indices } of soles) {
         mesh.skeleton.update();
         for (const i of indices) {
            mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
            lowest = Math.min(lowest, vertex.y);
         }
      }
      return lowest;
   };
   const armRest = new Map(["LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"].map((name) => {
      const bone = find(name);
      return [bone, bone.quaternion.clone()] as const;
   }));
   const handPoses = new Map((["Left", "Right"] as const).map((side) => {
      const hand = find(`${side}Hand`);
      const sign = side === "Left" ? 1 : -1;
      const fingers = find(`${side}HandMiddle1`).getWorldPosition(new Vector3()).sub(hand.getWorldPosition(new Vector3())).normalize();
      const rest = hand.getWorldQuaternion(new Quaternion());
      const towards = (direction: Vector3) => new Quaternion().setFromUnitVectors(fingers, direction.normalize()).multiply(rest);
      return [side, { rest, up: towards(new Vector3(sign * 0.08, 1, 0.12)), down: towards(new Vector3(sign * 0.08, -1, 0.12)) }] as const;
   }));
   const weight = (t: number, keys: [number, number][]) => {
      for (let i = 1; i < keys.length; i++) {
         const [end, value] = keys[i];
         if (t <= end) {
            const [start, previous] = keys[i - 1];
            return previous + (value - previous) * smooth((t - start) / (end - start));
         }
      }
      return keys[keys.length - 1][1];
   };
   const smoothstep = (min: number, max: number, val: number) => smooth(Math.max(0, Math.min(1, (val - min) / (max - min))));
   const applyWorld = (bone: Object3D, delta: Quaternion) => {
      const world = bone.getWorldQuaternion(new Quaternion());
      const parent = bone.parent!.getWorldQuaternion(new Quaternion());
      bone.quaternion.copy(parent.invert().multiply(delta).multiply(world));
      root.updateMatrixWorld(true);
   };
   const aim = (bone: Object3D, child: Object3D, direction: Vector3) => {
      const from = child.getWorldPosition(new Vector3()).sub(bone.getWorldPosition(new Vector3())).normalize();
      applyWorld(bone, new Quaternion().setFromUnitVectors(from, direction.normalize()));
   };

   // Interpolate angles along a forward arc: normalizing a lerp between opposing vectors snaps near its midpoint.
   const armDirection = (side: number, spread: number, angle: number) =>
      new Vector3(side * spread, -Math.cos(angle), Math.sin(angle)).normalize();

   const times = [...new Set([
      ...Array.from({ length: Math.round(JUMP_DURATION * JUMP_FPS) + 1 }, (_, frame) => frame / JUMP_FPS),
       JUMP_TAKEOFF, JUMP_LANDING, 0.85, 2.20, 2.55, 2.75,
   ])].sort((a, b) => a - b);

   for (const t of times) {
      for (const { track, bone, first } of pose) {
         if (track.name.endsWith(".quaternion")) bone.quaternion.fromArray(first);
         else if (track.name.endsWith(".position")) bone.position.fromArray(first);
      }
      root.updateMatrixWorld(true);

      // Only vertical root motion; knee flexion supplies anticipation and impact absorption.
      hips.position.copy(hipsRest);

      // Torso & head posture
      const lean = weight(t, [
         [0, 0],
         [0.15, 0],
         [0.45, 0.24],
         [JUMP_TAKEOFF, -0.05],
         [1.15, 0.18],
         [JUMP_LANDING, 0.22],
         [1.80, 0.26],
         [2.10, 0.15],
         [2.55, 0],
      ]);
      for (const [name, share] of [["Spine", 0.45], ["Spine1", 0.35], ["Spine2", 0.20]] as const) {
         applyWorld(find(name), new Quaternion().setFromAxisAngle(X_AXIS, lean * share));
      }
      applyWorld(find("Head"), new Quaternion().setFromAxisAngle(X_AXIS, -lean * 0.6));

      // Legs: crouch, launch extension, flight tuck, touchdown cushion, and recovery
      const thigh = weight(t, [
         [0, 0],
         [0.15, 0],
         [0.45, 0.55],
         [JUMP_TAKEOFF, 0.05],
         [1.15, 0.65],
         [1.55, 0.40],
         [JUMP_LANDING, 0.45],
         [1.80, 0.60],
         [2.10, 0.25],
         [2.55, 0],
      ]);
      const shin = weight(t, [
         [0, 0],
         [0.15, 0],
         [0.45, -0.75],
         [JUMP_TAKEOFF, -0.05],
         [1.15, -0.80],
         [1.55, -0.25],
         [JUMP_LANDING, -0.40],
         [1.80, -0.80],
         [2.10, -0.30],
         [2.55, 0],
      ]);
      const footPitch = weight(t, [
         [0, 0],
         [0.45, -0.20],
         [JUMP_TAKEOFF, 0.40],
         [1.15, 0.10],
         [1.55, 0.05],
         [JUMP_LANDING, -0.10],
         [1.80, -0.20],
         [2.55, 0],
      ]);
      const legBlend = weight(t, [[0, 0], [0.15, 1], [2.15, 1], [2.55, 0]]);

      for (const [i, side] of (["Left", "Right"] as const).entries()) {
         const upper = find(`${side}UpLeg`);
         const lower = find(`${side}Leg`);
         const upperRest = upper.quaternion.clone();
         const lowerRest = lower.quaternion.clone();
         aim(upper, lower, new Vector3(side === "Left" ? 0.08 : -0.08, -Math.cos(thigh), Math.sin(thigh)));
         upper.quaternion.slerp(upperRest, 1 - legBlend);
         root.updateMatrixWorld(true);
         aim(lower, feet[i], new Vector3(0, -Math.cos(shin), Math.sin(shin)));
         lower.quaternion.slerp(lowerRest, 1 - legBlend);
         root.updateMatrixWorld(true);
         feet[i].quaternion.copy(feet[i].parent!.getWorldQuaternion(new Quaternion()).invert().multiply(footWorld[i]));
         applyWorld(feet[i], new Quaternion().setFromAxisAngle(X_AXIS, footPitch));
         root.updateMatrixWorld(true);
      }

      // Longer eased sweeps, followed by a separate relaxed return to the hips.
      const armActive = weight(t, [[0, 0], [0.10, 0], [0.40, 1], [2.20, 1], [2.75, 0]]);
      const upperAngle = weight(t, [[0, -0.65], [0.40, -0.65], [0.85, 2.64], [JUMP_LANDING, 2.64], [2.20, 0.11]]);
      const foreAngle = weight(t, [[0, -0.9], [0.40, -0.9], [0.85, 2.79], [JUMP_LANDING, 2.79], [2.20, 0.18]]);
      for (const side of ["Left", "Right"] as const) {
         const arm = find(`${side}Arm`);
         const fore = find(`${side}ForeArm`);
         const hand = find(`${side}Hand`);
         const sign = side === "Left" ? 1 : -1;
         if (armActive > 0) {
            aim(arm, fore, armDirection(sign, 0.24, upperAngle));
            arm.quaternion.slerp(armRest.get(arm)!, 1 - armActive);
            root.updateMatrixWorld(true);
            aim(fore, hand, armDirection(sign, 0.14, foreAngle));
            fore.quaternion.slerp(armRest.get(fore)!, 1 - armActive);
            root.updateMatrixWorld(true);
         }
         if (armActive > 0) {
            // Fixed world-space wrist poses avoid changing the slerp path as the elbows rotate.
            const { rest, up, down } = handPoses.get(side)!;
            let desired: Quaternion;
            if (t < 0.40) desired = rest.clone().slerp(down, armActive);
            else if (t < 0.85) desired = down.clone().slerp(up, smoothstep(0.40, 0.85, t));
            else if (t < JUMP_LANDING) desired = up.clone();
            else if (t < 2.20) desired = up.clone().slerp(down, smoothstep(JUMP_LANDING, 2.20, t));
            else desired = down.clone().slerp(rest, 1 - armActive);
            hand.quaternion.copy(hand.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(desired));
            root.updateMatrixWorld(true);
         }
      }

      const flight = Math.max(0, Math.min(1, (t - JUMP_TAKEOFF) / (JUMP_LANDING - JUMP_TAKEOFF)));
      const height = 4 * JUMP_HEIGHT * flight * (1 - flight);
      // A millimetre of eased clearance protects the soles between baked keyframes too.
      const clearance = 0.001 * smoothstep(0, 0.15, t) * (1 - smoothstep(2.55, 2.75, t));
      if (t > 0 && t < 2.75) {
         const worldHips = hips.getWorldPosition(new Vector3());
         worldHips.y += groundY - soleHeight() + height + clearance;
         hips.position.copy(hips.parent!.worldToLocal(worldHips));
         hips.position.x = hipsRest.x;
         hips.position.z = hipsRest.z;
      }

      for (const { track, bone, first, values } of pose) {
         if (track.name.endsWith(".quaternion")) values.push(bone.quaternion.x, bone.quaternion.y, bone.quaternion.z, bone.quaternion.w);
         else if (track.name.endsWith(".position")) values.push(bone.position.x, bone.position.y, bone.position.z);
         else values.push(...first);
      }
   }
   const tracks = pose.map(({ track, values }) => {
      if (track.name.endsWith(".quaternion")) return new QuaternionKeyframeTrack(track.name, times, values);
      if (track.name.endsWith(".position")) return new VectorKeyframeTrack(track.name, times, values);
      const hold = track.clone();
      hold.times = new Float32Array(times);
      hold.values = new Float32Array(values) as typeof hold.values;
      return hold;
   });
   return new AnimationClip("long-jump", JUMP_DURATION, tracks);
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
   const normalWait = mirrorLeftArm(model, spreadLeftArm(model, renamed(wait, "wait")));
   const longJump = buildLongJump(model, normalWait);
   const jump = longJump.clone();
   jump.name = "jump";
   return [normalWait, inPlace(walk, "walk"), buildRun(model, walk), renamed(shoo, "shoo"), buildBuild(model, wait), longJump, jump];
}
