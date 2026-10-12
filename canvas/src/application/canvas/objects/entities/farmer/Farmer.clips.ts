//* @type Helper
//* @context Canvas
//* @utility Exposes the four animation clips authored in the farmer GLB.

import { AnimationClip, Object3D, PropertyBinding, type KeyframeTrack } from "three";
import type { FarmerAnimation } from "./Farmer.types";

const FARMER_ROOT_BONE = "mixamorig:Hips";

const FARMER_CLIPS: Record<FarmerAnimation, string> = {
   idle: "Idle",
   walk: "Walk",
   relax: "Relax_Idle",
   herding: "Walk_Herding",
};

const nodeOf = (trackName: string) => trackName.slice(0, trackName.lastIndexOf("."));
const normalizeName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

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
   if (!rootBone) throw new Error(`The farmer GLB is missing the '${FARMER_ROOT_BONE}' root-motion bone.`);

   return (Object.entries(FARMER_CLIPS) as [FarmerAnimation, string][]).map(([id, sourceName]) => {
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
}
