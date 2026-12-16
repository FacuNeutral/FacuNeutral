//* @type Component
//* @context Canvas
//* @utility Lab view modes: swaps the model materials for a solid UV view or a ghost wireframe with a live skeleton overlay (bones or pivot hierarchy), and restores them afterwards.

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferAttribute, BufferGeometry, Color, EdgesGeometry, InstancedMesh, Group, LineBasicMaterial, LineSegments, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Points, SkinnedMesh, PointsMaterial, DoubleSide, Vector3 } from "three";
import type { ViewMode } from "../../state/canvasTestSettings";

/** Soft black, similar to Blender's viewport. */
export const DARK_BACKGROUND = "#232323";
/** Solid view (`uv`): mid gray like Blender's default viewport. */
export const SOLID_BACKGROUND = "#6b6b6b";
const MAX_JOINTS = 1500;

function overrideFor(mode: ViewMode): { material: Material; dispose: () => void } | null {
   if (mode === "uv") { const material = new MeshStandardMaterial({ color: "#c9cbd9", flatShading: true, roughness: 1, metalness: 0, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); material.userData.labPreview = true; return { material, dispose: () => material.dispose() }; }
   if (mode === "skeleton") { const material = new MeshBasicMaterial({ color: new Color("#6b7686"), wireframe: true, transparent: true, opacity: 0.28 }); material.userData.labPreview = true; return { material, dispose: () => material.dispose() }; }
   return null;
}

/** Non-mesh nodes of the model act as joints; each links to its nearest joint ancestor inside the model. */
function collectJoints(root: Object3D) {
   const joints: Object3D[] = [], parents: number[] = [];
   const visit = (node: Object3D, parent: number) => {
      const isJoint = !(node as Mesh).isMesh && !(node as Object3D & { isLight?: boolean }).isLight;
      let next = parent;
      if (isJoint && joints.length < MAX_JOINTS) { joints.push(node); parents.push(parent); next = joints.length - 1; }
      node.children.forEach((child) => visit(child, next));
   };
   visit(root, -1);
   return { joints, parents };
}

export default function LabViewModeEffects({ mode, target, modelKey }: { mode: ViewMode; target: RefObject<Group | null>; modelKey: string }) {
   const original = useRef(new Map<Mesh, Material | Material[]>());
   const replacement = useRef<Material | null>(null);
   const edges = useRef(new Map<Object3D, Object3D>());
   const edgeMaterial = useRef(new LineBasicMaterial({ color: "#23232b", transparent: true, opacity: 0.7 }));
   const edgeMesh = useRef(new MeshBasicMaterial({ color: "#23232b", wireframe: true, transparent: true, opacity: 0.5 }));
   const sweep = useRef(0);
   useEffect(() => { const list = [edgeMaterial.current, edgeMesh.current]; return () => list.forEach((material) => material.dispose()); }, []);

   // Blender-like face outlines: sharp edges for plain meshes, a wireframe twin for instanced and skinned ones.
   const addEdges = (mesh: Mesh) => {
      let edge: Object3D;
      if ((mesh as InstancedMesh).isInstancedMesh) {
         const instanced = mesh as InstancedMesh;
         const twin = new InstancedMesh(mesh.geometry, edgeMesh.current, instanced.instanceMatrix.count);
         twin.instanceMatrix = instanced.instanceMatrix;
         twin.count = instanced.count;
         edge = twin;
      } else if ((mesh as SkinnedMesh).isSkinnedMesh) {
         const skinned = mesh as SkinnedMesh;
         const twin = new SkinnedMesh(mesh.geometry, edgeMesh.current);
         twin.bind(skinned.skeleton, skinned.bindMatrix);
         edge = twin;
      } else {
         edge = new LineSegments(new EdgesGeometry(mesh.geometry, 15), edgeMaterial.current);
      }
      edge.userData.labEdge = true;
      edge.raycast = () => undefined;
      edge.frustumCulled = false;
      mesh.add(edge);
      edges.current.set(mesh, edge);
   };
   const overlay = useRef<Group>(null);
   const skeleton = useRef<{ joints: Object3D[]; parents: number[]; count: number }>({ joints: [], parents: [], count: -1 });

   const apply = () => {
      const root = target.current;
      const material = replacement.current;
      if (!root || !material) return;
      root.traverse((node) => {
         const mesh = node as Mesh;
         if (!mesh.isMesh || mesh.userData.labEdge || original.current.has(mesh)) return;
         original.current.set(mesh, mesh.material);
         mesh.material = Array.isArray(mesh.material) ? mesh.material.map(() => material) : material;
         if (mode === "uv") addEdges(mesh);
      });
   };

   // Created on every run: a disposed texture or material must not be reused, since StrictMode runs effects twice.
   useEffect(() => {
      const override = overrideFor(mode);
      replacement.current = override?.material ?? null;
      apply();
      const saved = original.current;
      return () => {
         saved.forEach((material, mesh) => { mesh.material = material; });
         saved.clear();
         edges.current.forEach((edge, mesh) => { mesh.remove(edge); if ((edge as LineSegments).isLineSegments) (edge as LineSegments).geometry.dispose(); });
         edges.current.clear();
         replacement.current = null;
         override?.dispose();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [mode, modelKey]);

   const overlayObjects = useMemo(() => {
      const lines = new BufferGeometry(), points = new BufferGeometry();
      lines.setAttribute("position", new BufferAttribute(new Float32Array(MAX_JOINTS * 6), 3));
      points.setAttribute("position", new BufferAttribute(new Float32Array(MAX_JOINTS * 3), 3));
      const lineObject = new LineSegments(lines, new LineBasicMaterial({ color: "#ffc93c", depthTest: false, transparent: true }));
      const pointObject = new Points(points, new PointsMaterial({ color: "#ff5533", size: 7, sizeAttenuation: false, depthTest: false, transparent: true }));
      for (const object of [lineObject, pointObject]) { object.renderOrder = 999; object.frustumCulled = false; }
      return { lineObject, pointObject };
   }, []);

   useEffect(() => () => {
      for (const object of [overlayObjects.lineObject, overlayObjects.pointObject]) { object.geometry.dispose(); (object.material as Material).dispose(); }
   }, [overlayObjects]);

   const world = useMemo(() => new Vector3(), []);
   useFrame(() => {
      const root = target.current;
      if (!root) return;
      // New meshes appear when GLB models finish loading, so the swap is re-applied now and then.
      if (replacement.current && ++sweep.current % 20 === 0) apply();
      edges.current.forEach((edge, mesh) => { if ((mesh as InstancedMesh).isInstancedMesh) (edge as InstancedMesh).count = (mesh as InstancedMesh).count; });
      const show = mode === "skeleton";
      if (overlay.current) overlay.current.visible = show;
      if (!show) return;

      let nodes = 0;
      root.traverse(() => { nodes++; });
      const state = skeleton.current;
      if (state.count !== nodes) Object.assign(state, collectJoints(root), { count: nodes });
      root.updateMatrixWorld(true);
      const lineAttr = overlayObjects.lineObject.geometry.getAttribute("position") as BufferAttribute;
      const pointAttr = overlayObjects.pointObject.geometry.getAttribute("position") as BufferAttribute;
      let segments = 0;
      state.joints.forEach((joint, i) => {
         joint.getWorldPosition(world);
         pointAttr.setXYZ(i, world.x, world.y, world.z);
         const parent = state.parents[i];
         if (parent < 0) return;
         lineAttr.setXYZ(segments * 2 + 1, world.x, world.y, world.z);
         state.joints[parent].getWorldPosition(world);
         lineAttr.setXYZ(segments * 2, world.x, world.y, world.z);
         segments++;
      });
      lineAttr.needsUpdate = pointAttr.needsUpdate = true;
      overlayObjects.lineObject.geometry.setDrawRange(0, segments * 2);
      overlayObjects.pointObject.geometry.setDrawRange(0, state.joints.length);
   });

   return <group ref={overlay} visible={false}><primitive object={overlayObjects.lineObject} /><primitive object={overlayObjects.pointObject} /></group>;
}
