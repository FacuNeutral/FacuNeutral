import {
   CylinderGeometry, DataTexture, DoubleSide, LatheGeometry, LinearFilter,
   LinearMipmapLinearFilter, MeshPhysicalMaterial, RGBAFormat, SRGBColorSpace, Vector2,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { seededNoise } from "../primaryGeometry";
import { SILO_BASE_Y, SILO_RADIUS, SUPPLY_TEXTURED_METAL_MATERIAL, VISOR_HALF_ANGLE } from "./supplyGeometry";

const BAY_COUNT = 10;
const SEGMENTS_PER_BAY = 4;
const RADIAL_SEGMENTS = (BAY_COUNT + 2) * SEGMENTS_PER_BAY;
const BODY_ARC = Math.PI * 2 - 2 * VISOR_HALF_ANGLE;
const BODY_BOTTOM = 1.65;
const BODY_TOP = 3.33;

function rolledProfile(profile: [radius: number, height: number][]) {
   return new LatheGeometry(profile.map(([radius, height]) => new Vector2(radius, height)), RADIAL_SEGMENTS);
}

// Leave two bay widths open for the sight glass and animated contents.
const shell = new CylinderGeometry(SILO_RADIUS, SILO_RADIUS, BODY_TOP - BODY_BOTTOM,
   BAY_COUNT * SEGMENTS_PER_BAY, 1, true, VISOR_HALF_ANGLE, BODY_ARC);
shell.translate(0, (BODY_TOP + BODY_BOTTOM) / 2, 0);

const roof = new CylinderGeometry(0.15, 0.73, 0.49, RADIAL_SEGMENTS, 1, true);
roof.translate(0, 3.61, 0);

const rims = [
   rolledProfile([[0, SILO_BASE_Y], [0.719, SILO_BASE_Y], [0.733, 1.582], [0.733, 1.659], [0.721, 1.675], [0, 1.675]]),
   rolledProfile([[0, 3.30], [0.721, 3.30], [0.736, 3.315], [0.736, 3.357], [0.728, 3.371], [0, 3.371]]),
   rolledProfile([[0, 3.839], [0.156, 3.839], [0.168, 3.851], [0.168, 3.951], [0.15, 3.97], [0, 3.97]]),
];
const rings = mergeGeometries(rims)!;
rims.forEach((rim) => rim.dispose());

const seams = Array.from({ length: BAY_COUNT - 1 }, (_, index) => {
   const angle = VISOR_HALF_ANGLE + (index + 1) * BODY_ARC / BAY_COUNT;
   const radius = SILO_RADIUS - 0.003;
   return new CylinderGeometry(0.011, 0.011, 1.65, 8)
      .translate(radius * Math.sin(angle), 2.485, radius * Math.cos(angle));
});
const panelSeams = mergeGeometries(seams)!;
seams.forEach((seam) => seam.dispose());

/** A subtle, directional grain remains visible at any selected metal roughness. */
function brushedAluminumMap() {
   const size = 128;
   const pixels = new Uint8Array(size * size * 4);
   for (let y = 0; y < size; y++) {
      const streak = 237 + 16 * seededNoise(y + 1);
      for (let x = 0; x < size; x++) {
         const offset = (y * size + x) * 4;
         const value = Math.round(streak + 2 * seededNoise(offset));
         pixels.set([value, value, value, 255], offset);
      }
   }
   const texture = new DataTexture(pixels, size, size, RGBAFormat);
   texture.colorSpace = SRGBColorSpace;
   texture.magFilter = LinearFilter;
   texture.minFilter = LinearMipmapLinearFilter;
   texture.generateMipmaps = true;
   texture.needsUpdate = true;
   return texture;
}

const aluminum = new MeshPhysicalMaterial({
   color: "#b7c0c0", metalness: 0.9, roughness: 0.36, map: brushedAluminumMap(),
   envMap: SUPPLY_TEXTURED_METAL_MATERIAL.envMap, envMapIntensity: 0.45, side: DoubleSide,
});
aluminum.userData.textureGroup = "supply-metal";
const trim = aluminum.clone();
trim.color.multiplyScalar(0.87);
trim.roughness = 0.31;

export default function SiloReservoir() {
   return <group name="procedural-silo" dispose={null}>
      <instancedMesh name="silo-shell" args={[shell, aluminum, 1]} castShadow receiveShadow />
      <instancedMesh name="silo-roof" args={[roof, aluminum, 1]} castShadow receiveShadow />
      <instancedMesh name="silo-rims-and-cap" args={[rings, trim, 1]} castShadow receiveShadow />
      <instancedMesh name="silo-panel-seams" args={[panelSeams, trim, 1]} castShadow receiveShadow />
   </group>;
}
