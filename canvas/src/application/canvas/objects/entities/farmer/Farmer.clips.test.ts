/// <reference types="node" />
import { readFile } from "node:fs/promises";
import { AnimationClip, AnimationMixer, LoopOnce, Object3D, Quaternion, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { beforeAll, describe, expect, it } from "vitest";
import { buildFarmerClips } from "./Farmer.clips";

let model: Object3D;
let clips: AnimationClip[];

beforeAll(async () => {
   const data = await readFile(new URL("../../../models/female-farmer-model.glb", import.meta.url));
   const loader = new GLTFLoader();
   // Exercise the actual rig without needing a browser to decode its skin texture.
   loader.register((parser) => ({
      name: "test-rig-only",
      beforeRoot: async () => {
         for (const mesh of parser.json.meshes) {
            for (const primitive of mesh.primitives) delete primitive.material;
         }
      },
   }));
   const gltf = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
   model = gltf.scene;
   clips = buildFarmerClips(model, gltf.animations);
});

describe("farmer long jump", () => {
   it("finishes with every bone back in the normal wait pose and a seamless loop", () => {
      const wait = clips.find((clip) => clip.name === "wait")!;
      const jump = clips.find((clip) => clip.name === "long-jump")!;
      expect(jump.validate()).toBe(true);
      for (const track of jump.tracks) {
         const normal = wait.tracks.find((candidate) => candidate.name === track.name)!;
         const size = track.getValueSize();
         for (const values of [track.values.slice(0, size), track.values.slice(-size)]) {
            if (track.name.endsWith(".quaternion")) {
               // q and -q represent the same orientation.
               const actual = new Quaternion().fromArray(values).normalize();
               const expected = new Quaternion().fromArray(normal.values).normalize();
               expect(Math.abs(actual.dot(expected)), track.name).toBeCloseTo(1, 6);
            } else {
               expect(Array.from(values), track.name).toEqual(Array.from(normal.values.slice(0, size)));
            }
         }
      }
   });

   it("jumps vertically, lowers both hands on landing and recovers its ground-level position", () => {
      const root = clone(model);
      const mixer = new AnimationMixer(root);
      const jump = clips.find((clip) => clip.name === "long-jump")!;
      const action = mixer.clipAction(jump).setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
      const position = (name: string) => root.getObjectByName(`mixamorig${name}`)!.getWorldPosition(new Vector3());
      const sample = (time: number) => {
         mixer.setTime(time);
         root.updateMatrixWorld(true);
         return {
            ground: Math.min(position("LeftFoot").y, position("RightFoot").y),
            forward: position("Hips").z,
            leftHand: position("LeftHand").y - position("Hips").y,
            rightHand: position("RightHand").y - position("Hips").y,
         };
      };
      const rest = sample(0);
      for (const time of [2.85, 2.95]) {
         expect(sample(time).ground, `ground at ${time}`).toBeCloseTo(rest.ground, 3);
      }
      const airborne = sample(1.2);
      expect(airborne.ground - rest.ground).toBeGreaterThan(0.3);
      const hipsTrack = jump.tracks.find((track) => track.name.endsWith("Hips.position"))!;
      for (let i = 0; i < hipsTrack.values.length; i += 3) {
         expect(hipsTrack.values[i]).toBe(hipsTrack.values[0]);
         expect(hipsTrack.values[i + 2]).toBe(hipsTrack.values[2]);
      }
      const lowered = sample(2.3);
      expect(airborne.leftHand - lowered.leftHand).toBeGreaterThan(0.2);
      expect(airborne.rightHand - lowered.rightHand).toBeGreaterThan(0.2);
      const recovered = sample(2.9);
      expect(recovered.forward).toBeCloseTo(rest.forward, 5);
      expect(recovered.leftHand).toBeCloseTo(rest.leftHand, 5);
      expect(recovered.rightHand).toBeCloseTo(rest.rightHand, 5);
   });

   it("points both forearms and fingers upward throughout the raised-arm flight pose", () => {
      const root = clone(model);
      const mixer = new AnimationMixer(root);
      mixer.clipAction(clips.find((clip) => clip.name === "long-jump")!).play();
      const position = (name: string) => root.getObjectByName(`mixamorig${name}`)!.getWorldPosition(new Vector3());
      for (const time of [0.85, 1.2, 1.6]) {
         mixer.setTime(time);
         root.updateMatrixWorld(true);
         for (const side of ["Left", "Right"]) {
            const forearm = position(`${side}Hand`).sub(position(`${side}ForeArm`)).normalize();
            expect(forearm.y, `${side} forearm at ${time}`).toBeGreaterThan(0.5);
            for (const finger of ["Index", "Middle", "Ring", "Pinky"]) {
               const direction = position(`${side}Hand${finger}3`).sub(position(`${side}Hand${finger}1`)).normalize();
               expect(direction.y, `${side} ${finger} at ${time}`).toBeGreaterThan(0.75);
            }
         }
      }
   });

   it("keeps the actual boot geometry above the floor, including between keyframes", () => {
      const root = clone(model);
      const mixer = new AnimationMixer(root);
      mixer.clipAction(clips.find((clip) => clip.name === "long-jump")!).play();
      const meshes: SkinnedMesh[] = [];
      root.traverse((node) => { if (node instanceof SkinnedMesh) meshes.push(node); });
      const vertex = new Vector3();
      const lowestPoint = (time: number) => {
         mixer.setTime(time);
         root.updateMatrixWorld(true);
         let lowest = Infinity;
         for (const mesh of meshes) {
            mesh.skeleton.update();
            for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
               mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
               lowest = Math.min(lowest, vertex.y);
            }
         }
         return lowest;
      };
      const floor = lowestPoint(0);
      for (let frame = 0; frame < 180; frame++) {
         const time = (frame + 0.5) / 60;
         const height = lowestPoint(time) - floor;
         expect(height, `sole clearance at ${time}`).toBeGreaterThanOrEqual(-0.0005);
         if (time < 0.65 || time > 1.65) expect(height, `ground contact at ${time}`).toBeLessThan(0.004);
      }
      expect(lowestPoint(1.15) - floor).toBeCloseTo(0.441, 3);
   });

   it("moves the arms and wrists without sudden frame-to-frame rotation jumps", () => {
      const root = clone(model);
      const mixer = new AnimationMixer(root);
      mixer.clipAction(clips.find((clip) => clip.name === "long-jump")!).play();
      const names = ["LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"];
      const previous = new Map<string, Quaternion>();
      for (let frame = 0; frame < 180; frame++) {
         mixer.setTime(frame / 60);
         root.updateMatrixWorld(true);
         for (const name of names) {
            const rotation = root.getObjectByName(`mixamorig${name}`)!.getWorldQuaternion(new Quaternion());
            if (previous.has(name)) {
               expect(rotation.angleTo(previous.get(name)!), `${name} at ${frame / 60}`).toBeLessThan(0.35);
            }
            previous.set(name, rotation);
         }
      }
   });
});
