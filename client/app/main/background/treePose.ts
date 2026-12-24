import { Vector3 } from "three";

export function treePose(aspect: number, showcase: boolean, lean: number) {
   const scale = Math.min(1.15, aspect * (showcase ? .52 : .65));
   const x = -2.48 * aspect + .21 * scale;
   const y = 3.78 - 2.86 * scale;
   // The first branch was grown at atan(.65) from vertical.
   const angle = Math.atan(.65) - lean * Math.PI / 180;
   const origin = new Vector3(x, y, 4);
   return { scale, angle, origin };
}
