import { SphereGeometry, TorusGeometry } from "three";
import { SensorBuilder } from "./sensorModel";

const IVORY = "#d9cdb3", EDGE = "#eee2c9", IRON = "#353d40";

function mount() {
   const b = new SensorBuilder();
   b.cylinder("wall-rosette", .15, .045, [0, .23, .025], IVORY, [Math.PI / 2, 0, 0]);
   for (const x of [-.085, .085]) for (const y of [.15, .31]) {
      b.cylinder("mount-screw", .014, .009, [x, y, .053], IRON, [Math.PI / 2, 0, 0]);
      b.box("screw-slot", [.016, .003, .002], [x, y, .059], "#858880");
   }
   b.cylinder("support-neck", .04, .14, [0, .23, .12], IVORY, [Math.PI / 2, 0, 0]);
   b.add("swivel-bearing", new SphereGeometry(.061, 16, 10), IRON, [0, .23, .19]);
   return b.finish("camera-wall-mount");
}

function head() {
   const b = new SensorBuilder();
   b.box("rounded-housing", [.31, .255, .43], [0, 0, .19], IVORY, .055);
   b.box("rear-seam", [.307, .25, .018], [0, 0, .015], IRON, .05);
   b.box("front-gasket", [.283, .223, .025], [0, 0, .409], IRON, .045);
   // Open sunshade: top and sides leave the recessed glass visible.
   b.box("sunshade-top", [.35, .032, .49], [0, .14, .23], EDGE, .014);
   for (const x of [-.166, .166]) b.box("sunshade-cheek", [.025, .18, .48], [x, .055, .23], EDGE, .012);
   b.add("roof-led-bezel", new TorusGeometry(.028, .004, 6, 20), IRON, [0, .158, .31], [Math.PI / 2, 0, 0]);
   b.cylinder("lens-barrel", .105, .035, [0, -.008, .436], "#171f24", [Math.PI / 2, 0, 0]);
   b.add("lens-metal-ring", new TorusGeometry(.087, .009, 8, 32), "#626869", [0, -.008, .457]);
   b.add("blue-optical-glass", new SphereGeometry(1, 24, 12).scale(.078, .078, .018), "#243c55", [0, -.008, .459]);
   b.add("lens-reflection", new SphereGeometry(.012, 12, 8), "#b4d9db", [-.025, .021, .475]);
   b.add("lens-small-reflection", new SphereGeometry(.005, 10, 6), "#e2f2e6", [-.009, .038, .474]);
   return b.finish("camera-articulated-head");
}

export const CAMERA_MOUNT = mount();
export const CAMERA_HEAD = head();
export const CAMERA_LENS: [number, number, number] = [0, -.008, .481];
