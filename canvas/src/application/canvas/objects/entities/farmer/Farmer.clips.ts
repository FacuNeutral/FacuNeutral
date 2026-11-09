//* @type Helper
//* @context Canvas
//* @utility Exposes authored farmer clips and an idle-based greeting with a reversed return.

import { AnimationClip, AnimationMixer, Matrix4, Object3D, PropertyBinding, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack, type KeyframeTrack } from "three";
import type { FarmerAnimation } from "./Farmer.types";
import { buildSupplyClip } from "./Farmer.supplyClips";

const FARMER_ROOT_BONE = "mixamorig:Hips";

const FARMER_CLIPS = {
   idle: "Idle",
   walk: "Walk",
   relax: "Relax_Idle",
   herding: "Walk_Herding",
};

const nodeOf = (trackName: string) => trackName.slice(0, trackName.lastIndexOf("."));
const normalizeName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

export function getHerdingPose(model: Object3D, clip: AnimationClip) {
   const raisedHandsTime = 32 / 24;
   return clip.tracks.flatMap((track) => {
      const name = nodeOf(track.name);
      if (!(track instanceof QuaternionKeyframeTrack) || !/(?:left|right)(?:shoulder|arm|forearm|hand\w*)$/i.test(name)) return [];
      const bone = model.getObjectByName(name);
      const rotation = new Quaternion().fromArray(track.InterpolantFactoryMethodLinear().evaluate(raisedHandsTime));
      return bone ? [{ bone, rotation, walkRotation: new Quaternion() }] : [];
   });
}

function buildGreeting(model: Object3D, idle: AnimationClip): AnimationClip {
   // Sample a private hierarchy so authoring never changes the cached GLB or another instance.
   const rig = model.clone(true);
   const mixer = new AnimationMixer(rig);
   mixer.clipAction(idle).play();
   const bone = (suffix: string) => {
      let result: Object3D | undefined;
      rig.traverse((node) => { if (normalizeName(node.name) === `mixamorig${suffix.toLowerCase()}`) result = node; });
      if (!result) throw new Error(`The farmer greeting requires '${suffix}'.`);
      return result;
   };
   const arm = bone("RightArm"), forearm = bone("RightForeArm"), hand = bone("RightHand"), neck = bone("Neck"), head = bone("Head");
   const fingers = ["Index", "Middle", "Ring", "Pinky"].flatMap((finger, index) =>
      [1, 2, 3].map((joint) => ({ node: bone(`RightHand${finger}${joint}`), spread: joint === 1 ? (index - 1.5) * 0.045 : 0 })),
   );
   const modified = [arm, forearm, hand, neck, head, ...fingers.map(({ node }) => node)];
   const values = modified.map(() => [] as number[]);
   const baseSamples = idle.tracks.filter((track) => !modified.some((node) => track.name === `${node.name}.quaternion`)).map((track) => {
      const node = PropertyBinding.findNode(rig, nodeOf(track.name));
      if (!(node instanceof Object3D)) throw new Error(`Missing greeting track node: ${track.name}`);
      const property = track.name.slice(track.name.lastIndexOf(".") + 1) as "position" | "quaternion" | "scale";
      return { name: track.name, node, property, values: [] as number[] };
   });
   const times: number[] = [];
   const smooth = (value: number) => { const x = Math.max(0, Math.min(1, value)); return x * x * (3 - 2 * x); };
   const parentRotation = new Quaternion();
   const localTarget = new Quaternion();
   const basis = new Matrix4();
   const direction = new Vector3(), side = new Vector3(), forward = new Vector3(1, 0, 0);
   const aim = (node: Object3D, y: Vector3, weight: number) => {
      // Local Y follows the bone; local X faces the viewer (+X in the entity contract).
      direction.copy(y).normalize();
      side.crossVectors(forward, direction).normalize();
      const facing = new Vector3().crossVectors(direction, side).normalize();
      basis.makeBasis(facing, direction, side);
      node.parent!.getWorldQuaternion(parentRotation);
      localTarget.copy(parentRotation).invert().multiply(new Quaternion().setFromRotationMatrix(basis));
      node.quaternion.slerp(localTarget, weight);
      node.updateWorldMatrix(false, true);
   };
   mixer.setTime(0);
   rig.updateMatrixWorld(true);
   const gaze = head.getWorldQuaternion(new Quaternion());
   const neckGaze = neck.getWorldQuaternion(new Quaternion());
   const pitch = new Quaternion(), gazeTarget = new Quaternion();
   const raiseEnd = 0.7, greetingEnd = 2.4, duration = 3.2;
   for (let frame = 0; frame <= duration * 30; frame++) {
      const time = frame / 30;
      // Close the idle cycle at the raised pose, then replay the entire preparation backwards.
      // This reverses the body and fingers as well as the arm, ending at the exact first pose.
      const preparation = time > greetingEnd ? raiseEnd * (duration - time) / (duration - greetingEnd) : Math.min(time, raiseEnd);
      const idleTime = time <= raiseEnd || time > greetingEnd
         ? preparation
         : raiseEnd + idle.duration * smooth((time - raiseEnd) / (greetingEnd - raiseEnd));
      mixer.setTime(idleTime);
      rig.updateMatrixWorld(true);
      // Start descending before the last wrist swing ends, with no slow ease-in at the top.
      const lift = time > greetingEnd ? (preparation / raiseEnd) ** 2 : smooth(preparation / raiseEnd);
      const waving = smooth((time - raiseEnd) / 0.18) * (1 - smooth((time - 2.25) / 0.25));
      const swing = Math.sin((time - 0.7) * Math.PI * 2 * 3.3) * waving;
      aim(arm, new Vector3(0.12, -0.25, 0.96), lift);
      aim(forearm, new Vector3(0.08, 1, 0.28 * swing), lift);
      aim(hand, new Vector3(0.02, 1, 0.48 * swing), lift);
      for (const { node, spread } of fingers) {
         localTarget.setFromAxisAngle(new Vector3(0, 0, 1), spread);
         node.quaternion.slerp(localTarget, lift);
      }
      // +Z pitches the +X-facing character upward. Head and Neck are siblings in this GLB,
      // so both receive the neck's tilt instead of relying on parent-child inheritance.
      pitch.setFromAxisAngle(new Vector3(0, 0, 1), 0.12 * lift);
      for (const [node, initial] of [[neck, neckGaze], [head, gaze]] as const) {
         node.parent!.getWorldQuaternion(parentRotation);
         gazeTarget.copy(pitch).multiply(initial);
         node.quaternion.copy(parentRotation.invert().multiply(gazeTarget));
      }
      times.push(time);
      modified.forEach((node, index) => values[index].push(...node.quaternion.toArray()));
      baseSamples.forEach((sample) => sample.values.push(...sample.node[sample.property].toArray()));
   }
   const tracks: KeyframeTrack[] = baseSamples.map((sample) => sample.property === "quaternion"
      ? new QuaternionKeyframeTrack(sample.name, times, sample.values)
      : new VectorKeyframeTrack(sample.name, times, sample.values));
   modified.forEach((node, index) => tracks.push(new QuaternionKeyframeTrack(`${node.name}.quaternion`, times, values[index])));
   mixer.stopAllAction();
   mixer.uncacheRoot(rig);
   return new AnimationClip("wave", duration, tracks);
}

function lockHorizontalRootMotion(track: KeyframeTrack, rootBone: Object3D) {
   const values = track.values;
   const stride = track.getValueSize();

   if (stride === 3) {
      for (let offset = 0; offset < values.length; offset += stride) {
         values[offset] = rootBone.position.x;
         values[offset + 2] = rootBone.position.z;
      }
      return;
   }

   // GLTF CUBICSPLINE stores an in-tangent, value and out-tangent for each key.
   if (stride === 9) {
      for (let offset = 0; offset < values.length; offset += stride) {
         values[offset] = values[offset + 2] = 0;
         values[offset + 3] = rootBone.position.x;
         values[offset + 5] = rootBone.position.z;
         values[offset + 6] = values[offset + 8] = 0;
      }
      return;
   }

   throw new Error(`The farmer root position track has an unsupported value size: ${stride}.`);
}

export function buildFarmerClips(model: Object3D, source: AnimationClip[]): AnimationClip[] {
   const clips = new Map(source.map((clip) => [normalizeName(clip.name), clip]));
   const rootTrackNode = source
      .flatMap((clip) => clip.tracks)
      .map((track) => nodeOf(track.name))
      .find((name) => normalizeName(name) === normalizeName(FARMER_ROOT_BONE));
   const rootBone = rootTrackNode ? PropertyBinding.findNode(model, rootTrackNode) : null;
   if (!(rootBone instanceof Object3D)) throw new Error(`The farmer GLB is missing the '${FARMER_ROOT_BONE}' root-motion bone.`);

   const result = (Object.entries(FARMER_CLIPS) as [FarmerAnimation, string][]).map(([id, sourceName]) => {
      const clip = clips.get(normalizeName(sourceName));
      if (!clip) throw new Error(`The farmer GLB is missing the '${sourceName}' animation clip.`);

      const result = clip.clone();
      result.name = id;
      result.tracks = result.tracks.filter((track) => PropertyBinding.findNode(model, nodeOf(track.name)) !== null);
      if (result.tracks.length === 0) throw new Error(`The farmer '${sourceName}' animation has no tracks for its rig.`);

      const rootPositionTrack = result.tracks.find((track) =>
         track.name.endsWith(".position") && normalizeName(nodeOf(track.name)) === normalizeName(FARMER_ROOT_BONE),
      );
      if (!rootPositionTrack) throw new Error(`The farmer '${sourceName}' animation is missing its root position track.`);
      lockHorizontalRootMotion(rootPositionTrack, rootBone);

      return result;
   });
   const idle = result.find((clip) => clip.name === "idle")!;
   const walk = result.find((clip) => clip.name === "walk")!;
   return [...result, buildSupplyClip(model, idle, "hold-chicken"), buildSupplyClip(model, walk, "hold-chicken-walk"), buildGreeting(model, idle), buildSupplyClip(model, idle, "carry"),
      buildSupplyClip(model, walk, "carry-walk"), buildSupplyClip(model, idle, "pour-corn"), buildSupplyClip(model, idle, "press-water"), buildSupplyClip(model, idle, "tablet"),
      buildSupplyClip(model, idle, "tablet-standing"), buildSupplyClip(model, walk, "tablet-walk"), buildSupplyClip(model, idle, "computer")];
}
