import { BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry, MeshStandardMaterial, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paintFacets, type EnvironmentModel } from "../../../shared/environmentModel";
import type { SensorLedMode } from "./Sensor.types";

type Point = [number, number, number];
const IVORY = "#d9cdb3", EDGE = "#eee2c9", IRON = "#353d40", STEEL = "#747d7b";
const source = "Procedural IoT equipment reconstructed from user-supplied sensor references";

/** Authored in +Z front, transformed to the existing sensors' +X front at the boundary. */
export class SensorBuilder {
   private parts: BufferGeometry[] = [];
   private names: { name: string; start: number; count: number }[] = [];
   private count = 0;
   add(name: string, geometry: BufferGeometry, color: string, position: Point = [0, 0, 0], rotation: Point = [0, 0, 0]) {
      geometry.rotateX(rotation[0]); geometry.rotateY(rotation[1]); geometry.rotateZ(rotation[2]); geometry.translate(...position);
      const painted = paintFacets(geometry, color, 0.025);
      this.names.push({ name, start: this.count, count: painted.getAttribute("position").count });
      this.count += painted.getAttribute("position").count;
      this.parts.push(painted);
   }
   box(name: string, size: Point, position: Point, color: string, radius = 0) {
      this.add(name, radius ? new RoundedBoxGeometry(...size, 3, radius) : new BoxGeometry(...size), color, position);
   }
   cylinder(name: string, radius: number, height: number, position: Point, color: string, rotation: Point = [0, 0, 0]) {
      this.add(name, new CylinderGeometry(radius, radius, height, 16), color, position, rotation);
   }
   finish(name: string): EnvironmentModel {
      const geometry = mergeGeometries(this.parts)!;
      this.parts.forEach(part => part.dispose());
      geometry.userData = { parts: this.names, procedural: true };
      geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      return { name, geometry, material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.18 }), source };
   }
}

/** Rounded cabinet, layered seam, recessed vents, screws and a geometry-only IoT mark. */
function cabinet(b: SensorBuilder, center: Point, s: number) {
   const p = (x: number, y: number, z: number): Point => [center[0] + x * s, center[1] + y * s, center[2] + z * s];
   b.box("cabinet-rear", [.128 * s, .18 * s, .058 * s], center, IVORY, .014 * s);
   b.box("gasket-seam", [.125 * s, .175 * s, .008 * s], p(0, 0, .023), IRON, .013 * s);
   b.box("beveled-cover", [.12 * s, .17 * s, .018 * s], p(0, 0, .031), EDGE, .012 * s);
   b.box("inset-face", [.109 * s, .157 * s, .006 * s], p(0, 0, .041), IVORY, .01 * s);
   for (let i = 0; i < 3; i++) {
      b.box(`vent-recess-${i}`, [.077 * s, .008 * s, .004 * s], p(0, -.052 - i * .012, .045), STEEL, .003 * s);
      b.box(`vent-shadow-${i}`, [.07 * s, .0048 * s, .004 * s], p(0, -.052 - i * .012, .047), "#242b2c", .002 * s);
   }
   b.add("led-bezel", new TorusGeometry(.021 * s, .003 * s, 8, 32), STEEL, p(0, .04, .049));
   b.add("led-inner-rim", new TorusGeometry(.018 * s, .0015 * s, 8, 32), "#f3cbb4", p(0, .04, .051));
   for (const y of [-.055, .055]) for (const x of [-1, 1]) {
      b.cylinder(`cover-fastener-${x}-${y}`, .0045 * s, .004 * s, p(x * .064, y, 0), IRON, [0, 0, Math.PI / 2]);
   }
   // Letter strokes remain readable without a font download or raster decal.
   const stroke = (name: string, x: number, y: number, w: number, h: number) => b.box(name, [w * s, h * s, .0015 * s], p(x, y, .047), "#3d403b", .0006 * s);
   stroke("label-I", -.029, -.014, .005, .025);
   stroke("label-I-top", -.029, -.002, .014, .004);
   stroke("label-I-bottom", -.029, -.026, .014, .004);
   b.add("label-o", new TorusGeometry(.008 * s, .0023 * s, 6, 16), "#3d403b", p(-.004, -.018, .047));
   stroke("label-T-top", .023, -.002, .024, .005);
   stroke("label-T-stem", .023, -.015, .005, .027);
}

function cabinetModel() {
   const b = new SensorBuilder();
   cabinet(b, [0, .5, 0], 1 / .18);
   const model = b.finish("sensor-01-procedural");
   model.geometry.translate(0, 0, -.08334);
   model.geometry.scale(1, 1, .65);
   model.geometry.rotateY(Math.PI / 2);
   model.geometry.computeBoundingBox(); model.geometry.computeBoundingSphere();
   return model;
}

function stationModel() {
   const b = new SensorBuilder();
   b.box("foot-plate", [.19, .014, .15], [0, .007, 0], EDGE, .005);
   b.cylinder("mast-foot", .026, .065, [0, .046, 0], IVORY);
   b.cylinder("mast", .016, .86, [0, .48, 0], IVORY);
   // Four reinforcing triangular webs around the foot.
   for (let i = 0; i < 4; i++) {
      const shape = new Shape(); shape.moveTo(.018, .015); shape.lineTo(.063, .015); shape.lineTo(.018, .075); shape.closePath();
      b.add(`foot-gusset-${i}`, new ExtrudeGeometry(shape, { depth: .005, bevelEnabled: false }), EDGE, [0, 0, 0], [0, i * Math.PI / 2, 0]);
   }
   for (const x of [-.071, .071]) for (const z of [-.05, .05]) b.cylinder(`anchor-${x}-${z}`, .008, .008, [x, .018, z], IRON);
   for (const y of [.23, .38, .72, .84]) {
      b.cylinder(`mast-clamp-${y}`, .021, .017, [0, y, 0], IRON);
      b.cylinder(`clamp-bolt-${y}`, .005, .006, [0, y, .023], STEEL, [Math.PI / 2, 0, 0]);
   }
   cabinet(b, [0, .49, .025], 1);
   for (const x of [-.04, .04]) {
      b.cylinder(`cable-gland-${x}`, .006, .014, [x, .395, .025], IRON);
      const cable = new CatmullRomCurve3([new Vector3(x, .395, .025), new Vector3(x, .367, .023), new Vector3(x * .55, .35, .018), new Vector3(x * .3, .33, 0)]);
      b.add(`routed-cable-${x}`, new TubeGeometry(cable, 12, .002, 6, false), IRON);
   }
   b.box("dome-arm", [.106, .017, .024], [-.05, .773, 0], IVORY, .003);
   b.cylinder("dome-base", .032, .012, [-.098, .792, 0], IRON);
   b.add("irradiance-dome", new SphereGeometry(.03, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), EDGE, [-.098, .799, 0]);
   b.box("weather-crossbar", [.145, .016, .028], [0, .891, 0], IVORY, .004);
   for (const x of [-.065, .065]) {
      b.cylinder(`bearing-${x}`, .017, .024, [x, .912, 0], STEEL);
      b.cylinder(`axle-${x}`, .007, .037, [x, .934, 0], IRON);
   }
   return b.finish("sensor-02-procedural");
}

function cupsModel() {
   const b = new SensorBuilder();
   b.cylinder("anemometer-hub", .011, .025, [0, 0, 0], IRON);
   b.add("hub-cap", new SphereGeometry(.011, 16, 8), STEEL, [0, .014, 0]);
   // Hollow hemispherical cups face tangentially; they rotate as one balanced rotor.
   for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3;
      const radial = new Vector3(Math.cos(angle), 0, Math.sin(angle));
      const arm = new CylinderGeometry(.0025, .0025, .07, 10);
      // Orient the cylinder's Y axis along its radial arm.
      arm.rotateZ(Math.PI / 2); arm.rotateY(-angle);
      b.add(`rotor-arm-${i}`, arm, STEEL, [radial.x * .035, 0, radial.z * .035]);
      b.add(`hollow-cup-${i}`, new SphereGeometry(.026, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), IRON,
         [radial.x * .071, 0, radial.z * .071], [Math.PI / 2, -angle, 0]);
      b.add(`cup-rim-${i}`, new TorusGeometry(.026, .0014, 6, 24), STEEL,
         [radial.x * .071, 0, radial.z * .071], [0, -angle, 0]);
   }
   const model = b.finish("sensor-anemometer-rotor");
   model.material.side = DoubleSide;
   return model;
}

function vaneModel() {
   const b = new SensorBuilder();
   b.cylinder("vane-hub", .01, .023, [0, 0, 0], IRON);
   b.add("vane-cap", new SphereGeometry(.011, 16, 8), STEEL, [0, .013, 0]);
   b.cylinder("vane-boom", .0035, .1, [.045, 0, 0], STEEL, [0, 0, Math.PI / 2]);
   const shape = new Shape();
   shape.moveTo(.045, 0); shape.lineTo(.079, -.025); shape.lineTo(.127, -.025); shape.lineTo(.139, .027); shape.lineTo(.082, .027); shape.closePath();
   b.add("vane-tail", new ExtrudeGeometry(shape, { depth: .004, bevelEnabled: true, bevelSize: .001, bevelThickness: .001, bevelSegments: 1, steps: 1 }), IRON, [0, 0, -.002]);
   b.cylinder("vane-counterweight", .008, .022, [-.025, 0, 0], STEEL, [0, 0, Math.PI / 2]);
   return b.finish("sensor-direction-vane");
}

export const SENSOR_CABINET = cabinetModel();
export const SENSOR_STATION = stationModel();
export const SENSOR_CUPS = cupsModel();
export const SENSOR_VANE = vaneModel();
export const SENSOR_LED_GEOMETRY = new SphereGeometry(1, 24, 16);

/** Shared receiving bursts keep router and sensor status lights consistent. */
export function animateSensorLed(material: MeshStandardMaterial, time: number, mode: SensorLedMode = "data") {
   const phase = time % 3.1;
   const receiving = phase < .09 || (phase > .19 && phase < .25) || (phase > .39 && phase < .44);
   const intensity = mode === "off" ? 0 : mode === "steady" ? 1 : mode === "blink" ? (time % 1.6 < .8 ? 1 : 0) : receiving ? 1 : .04;
   material.emissiveIntensity = intensity * 2.1;
   material.color.setRGB(.18 + intensity * .58, .006 + intensity * .025, .004);
}

export function createSensorLedMaterial() {
   const material = new MeshStandardMaterial({ color: "#b90807", emissive: "#ff1805", emissiveIntensity: 1.8, roughness: .22, metalness: .08 });
   // A warm diode core behind a darker red lens, rather than a uniformly lit button.
   material.onBeforeCompile = shader => {
      shader.vertexShader = `varying vec2 sensorLensPosition;\n${shader.vertexShader}`
         .replace("#include <begin_vertex>", "#include <begin_vertex>\nsensorLensPosition = position.xy;");
      shader.fragmentShader = `varying vec2 sensorLensPosition;\n${shader.fragmentShader}`
         .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
            float diodeCore = pow(max(0.0, 1.0 - length(sensorLensPosition)), 2.5);
            totalEmissiveRadiance = totalEmissiveRadiance * 0.3 + vec3(1.0, 0.55, 0.13) * emissive.r * diodeCore;`);
   };
   material.customProgramCacheKey = () => "sensor-diode-lens-v1";
   material.userData.labPreview = true;
   return material;
}
