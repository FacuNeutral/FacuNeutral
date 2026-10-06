//* @type Component
//* @context Canvas
//* @utility Main farm scene with tiled terrain, connected pens and three exterior houses.

import MainScene from "./scene/MainScene";
import CanvasViewport from "./core/CanvasViewport";

export default function Canvas() {
   return <CanvasViewport><MainScene /></CanvasViewport>;
}
