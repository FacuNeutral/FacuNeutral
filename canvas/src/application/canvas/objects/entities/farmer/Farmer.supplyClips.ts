import { AnimationClip, AnimationMixer, MathUtils, Object3D, PropertyBinding, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from "three";
import { SACK_FADE_SECONDS, PRESS_HOLD_SECONDS, PRESS_TRANSITION_SECONDS } from "./Farmer.types";

export function findFarmerBone(model: Object3D, name: string): Object3D {
   const path = `mixamorig:${name}`;
   const bone = model.getObjectByName(PropertyBinding.sanitizeNodeName(path)) ?? model.getObjectByName(path);
   if (!bone) throw new Error(`The farmer rig is missing '${name}'.`);
   return bone;
}

export function buildSupplyClip(model: Object3D, base: AnimationClip, name: "carry" | "carry-walk" | "pour-corn" | "press-water" | "tablet") {
   const rig = model.clone(true);
   const mixer = new AnimationMixer(rig);
   mixer.clipAction(base).play();
   const pressing = name === "press-water", stowing = name === "pour-corn";
   const seated = name === "tablet";
   const duration = seated ? 4.8 : pressing ? PRESS_HOLD_SECONDS + 2 * PRESS_TRANSITION_SECONDS : stowing ? SACK_FADE_SECONDS : base.duration;
   const arms = (pressing ? ["Right"] : ["Left", "Right"]).map(side => ({
      upper: findFarmerBone(rig, `${side}Arm`),
      lower: findFarmerBone(rig, `${side}ForeArm`),
      hand: findFarmerBone(rig, `${side}Hand`),
      fingertip: findFarmerBone(rig, `${side}HandMiddle1`),
      index: seated ? findFarmerBone(rig, `${side}HandIndex1`) : undefined,
      pinky: seated ? findFarmerBone(rig, `${side}HandPinky1`) : undefined,
      side: side === "Right" ? 1 : -1,
   }));
   const samples = base.tracks.map(track => {
      const split = track.name.lastIndexOf(".");
      const node = PropertyBinding.findNode(rig, track.name.slice(0, split)) as Object3D;
      const property = track.name.slice(split + 1) as "position" | "quaternion" | "scale";
      return { track, node, property, values: [] as number[] };
   });
   const shoulder = new Vector3(), elbow = new Vector3(), wrist = new Vector3(), target = new Vector3();
   const axis = new Vector3(), bend = new Vector3(), direction = new Vector3(), current = new Vector3();
   const parent = new Quaternion(), turn = new Quaternion();
   const originalUpper = new Quaternion(), originalLower = new Quaternion(), originalHand = new Quaternion();
   const finger = new Vector3();
   const across = new Vector3(), palmAxis = new Vector3(), pinkyPosition = new Vector3();
   const tabletNormal = new Vector3(-.79, .61, 0).normalize();
   const aim = (joint: Object3D, from: Vector3, to: Vector3, child: Vector3) => {
      joint.parent!.getWorldQuaternion(parent).invert();
      direction.subVectors(to, from).normalize().applyQuaternion(parent);
      current.subVectors(child, from).normalize().applyQuaternion(parent);
      joint.quaternion.premultiply(turn.setFromUnitVectors(current, direction));
      joint.updateWorldMatrix(false, true);
   };
   const hips = seated ? findFarmerBone(rig, "Hips") : undefined;
   const legs = seated ? ["Left", "Right"].map((side, i) => ({
      side: i === 0 ? -1 : 1,
      thigh: findFarmerBone(rig, side + "UpLeg"),
      shin: findFarmerBone(rig, side + "Leg"),
      foot: findFarmerBone(rig, side + "Foot"),
      toe: findFarmerBone(rig, side + "ToeBase"),
   })) : [];
   const spine = seated ? findFarmerBone(rig, "Spine") : undefined;
   const neck = seated ? findFarmerBone(rig, "Neck") : undefined;
   const head = seated ? findFarmerBone(rig, "Head") : undefined;
   const tilt = new Quaternion();
   const vertical = new Vector3(0, 0, 1);
   // The mixer may skip unchanged tracks, so restore the seated source pose before applying offsets.
   mixer.setTime(0);
   const seatedRest = new Map<Object3D, { position: Vector3; quaternion: Quaternion }>();
   if (seated) rig.traverse(node => seatedRest.set(node, { position: node.position.clone(), quaternion: node.quaternion.clone() }));
   const times: number[] = [];
   const frames = seated ? 24 : Math.ceil(duration * 30);
   for (let frame = 0; frame <= frames; frame++) {
      const time = duration * frame / frames;
      times.push(time);
      if (seated) {
         for (const [node, rest] of seatedRest) {
            node.position.copy(rest.position);
            node.quaternion.copy(rest.quaternion);
         }
      } else mixer.setTime(time % base.duration);
      rig.updateMatrixWorld(true);
      if (hips && spine && neck) {
         hips.getWorldPosition(target);
         target.y = .13;
         hips.position.copy(hips.parent!.worldToLocal(target));
         spine.rotateOnWorldAxis(direction.set(1, 0, 0), -.18);
         const breath = Math.sin(time / duration * Math.PI * 2);
         for (const [bone, angle] of [[spine, -.24 + .009 * breath], [neck, -.23], [head!, -.18 - .004 * breath]] as const) {
            bone.parent!.getWorldQuaternion(parent).invert();
            bone.quaternion.premultiply(tilt.setFromAxisAngle(direction.copy(vertical).applyQuaternion(parent), angle));
         }
         rig.updateMatrixWorld(true);
         for (const { side, thigh, shin, foot, toe } of legs) {
            thigh.getWorldPosition(shoulder);
            shin.getWorldPosition(elbow);
            target.copy(shoulder).add(direction.set(.25, -.03, side * .025));
            aim(thigh, shoulder, target, elbow);
            shin.getWorldPosition(elbow);
            foot.getWorldPosition(wrist);
            target.copy(elbow).add(direction.set(.27, -.075, side * .012));
            aim(shin, elbow, target, wrist);
            foot.getWorldPosition(wrist);
            toe.getWorldPosition(finger);
            target.copy(wrist).add(direction.set(.022, .085, side * .012));
            aim(foot, wrist, target, finger);
         }
      }
      const release = stowing ? MathUtils.smoothstep(time, .38, SACK_FADE_SECONDS) : 0;
      const press = MathUtils.smoothstep(time, 0, PRESS_TRANSITION_SECONDS) *
         (1 - MathUtils.smoothstep(time, PRESS_TRANSITION_SECONDS + PRESS_HOLD_SECONDS, duration));
      const modified = new Map<Object3D, Quaternion>();
      for (const { upper, lower, hand, fingertip, index, pinky, side } of arms) {
         originalUpper.copy(upper.quaternion);
         originalLower.copy(lower.quaternion);
         upper.getWorldPosition(shoulder);
         lower.getWorldPosition(elbow);
         hand.getWorldPosition(wrist);
         const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(wrist);
         if (pressing) target.copy(wrist).lerp(new Vector3(.222, .77, .058), press);
         else if (seated) target.set(side > 0 ? .23 : -.04, side > 0 ? .355 : .025, side > 0 ? .075 : -.20);
         else target.copy(wrist).lerp(direction.set(.28, .57 + side * .018, side * .16), 1 - release);
         axis.subVectors(target, shoulder);
         const reach = MathUtils.clamp(axis.length(), Math.abs(a - b) + .001, a + b - .001);
         axis.normalize();
         const along = (a * a - b * b + reach * reach) / (2 * reach);
         bend.set(0, -1, side * (seated || pressing ? .7 : 1.35));
         bend.addScaledVector(axis, -bend.dot(axis)).normalize();
         target.copy(shoulder).addScaledVector(axis, reach);
         bend.multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along))).addScaledVector(axis, along).add(shoulder);
         aim(upper, shoulder, bend, elbow);
         lower.getWorldPosition(elbow);
         hand.getWorldPosition(wrist);
         aim(lower, elbow, target, wrist);
         {
            originalHand.copy(hand.quaternion);
            hand.getWorldPosition(wrist);
            fingertip.getWorldPosition(finger);
            target.copy(wrist);
            if (pressing) target.x += .1;
            else if (seated && side > 0) {
               // Follow the forearm along the back of the tablet to avoid a kink at the wrist.
               direction.subVectors(wrist, elbow).projectOnPlane(tabletNormal).normalize();
               direction.lerp(current.set(0, 0, -1), .25).normalize();
               target.add(direction);
            }
            else if (seated) target.add(direction.set(.09, 0, -.025));
            else target.add(direction.set(.076, -.012, -side * .034));
            aim(hand, wrist, target, finger);
            if (index && pinky) {
               // Roll around the finger direction to align the palm with its support surface.
               palmAxis.subVectors(target, wrist).normalize();
               across.subVectors(index.getWorldPosition(finger), pinky.getWorldPosition(pinkyPosition));
               across.addScaledVector(palmAxis, -across.dot(palmAxis)).normalize();
               if (side > 0) direction.crossVectors(palmAxis, tabletNormal);
               else direction.set(0, -1, 0).cross(palmAxis);
               direction.normalize();
               const roll = Math.atan2(palmAxis.dot(current.crossVectors(across, direction)), across.dot(direction));
               palmAxis.applyQuaternion(hand.parent!.getWorldQuaternion(parent).invert());
               hand.quaternion.premultiply(turn.setFromAxisAngle(palmAxis, roll));
            }
            modified.set(hand, originalHand.clone().slerp(hand.quaternion, pressing ? press : 1 - release));
            hand.quaternion.copy(originalHand);
         }
         modified.set(upper, pressing ? originalUpper.clone().slerp(upper.quaternion, press) : upper.quaternion.clone());
         modified.set(lower, pressing ? originalLower.clone().slerp(lower.quaternion, press) : lower.quaternion.clone());
         upper.quaternion.copy(originalUpper);
         lower.quaternion.copy(originalLower);
      }
      for (const { node, property, values } of samples) {
         values.push(...((property === "quaternion" && modified.get(node)) || node[property]).toArray());
      }
   }
   mixer.stopAllAction();
   mixer.uncacheRoot(rig);
   return new AnimationClip(name, duration, samples.map(({ track, property, values }) =>
      property === "quaternion" ? new QuaternionKeyframeTrack(track.name, times, values) : new VectorKeyframeTrack(track.name, times, values)));
}
