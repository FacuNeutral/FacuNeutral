import front from "../assets/bg/portrait-front.webp";
import right from "../assets/bg/portrait-right-level.webp";
import rightUp from "../assets/bg/portrait-right-up.webp";
import rightDown from "../assets/bg/portrait-right-down.webp";
import left from "../assets/bg/portrait-left-level.webp";
import leftUp from "../assets/bg/portrait-left-up.webp";
import leftDown from "../assets/bg/portrait-left-down.webp";
import backDown from "../assets/bg/portrait-back-down-1.webp";
import backLevel from "../assets/bg/portrait-back-level-1.webp";
import backUp from "../assets/bg/portrait-back-up-1.webp";
import frontUp from "../assets/bg/portrait-front-up.webp";
import frontDown from "../assets/bg/portrait-front-down.webp";
import frontClosed from "../assets/bg/portrait-front-closed.webp";
import frontClosedAlt from "../assets/bg/portrait-front-closed-alt.webp";
import frontUpClosed from "../assets/bg/portrait-front-up-closed.webp";
import frontDownClosed from "../assets/bg/portrait-front-down-closed.webp";
import leftUpClosed from "../assets/bg/portrait-left-up-closed.webp";
import leftClosed from "../assets/bg/portrait-left-level-closed.webp";
import leftDownClosed from "../assets/bg/portrait-left-down-closed.webp";
import rightUpClosed from "../assets/bg/portrait-right-up-closed.webp";
import rightClosed from "../assets/bg/portrait-right-level-closed.webp";
import rightDownClosed from "../assets/bg/portrait-right-down-closed.webp";
import backUpAlt from "../assets/bg/portrait-back-up-2.webp";
import backLevelAlt from "../assets/bg/portrait-back-level-2.webp";
import backDownAlt from "../assets/bg/portrait-back-down-2.webp";

export const illustrations = {
   all: "All illustrations",
   front: "Frente",
   right: "Perfil derecho",
   left: "Perfil izquierdo",
   back: "Espalda",
};

export const models = {
   model: "3D · Partículas",
   solid: "3D · Sólido",
};

export const subjects = { ...illustrations, ...models };
export const orientations = ["front", "right", "back", "left"] as const;

// The first four also supply the color projections for the particle surface.
export const views = [front, right, backDown, left, rightUp, rightDown, leftUp, leftDown, backLevel, backUp, frontUp, frontDown];

const regular = {
   front: [frontUp, front, frontDown],
   right: [rightUp, right, rightDown],
   left: [leftUp, left, leftDown],
   back: [backUp, backLevel, backDown],
};
const alternate = {
   front: [frontUpClosed, frontClosed, frontDownClosed],
   right: [rightUpClosed, rightClosed, rightDownClosed],
   left: [leftUpClosed, leftClosed, leftDownClosed],
   back: [backUpAlt, backLevelAlt, backDownAlt],
};
export const allViews = [...views, ...Object.values(alternate).flat(), frontClosedAlt];

export function poseImage(orientation: typeof orientations[number], tilt: number, pressed = false) {
   if (pressed && orientation === "front" && tilt > -.5 && tilt < -.2) return frontClosedAlt;
   const poses = (pressed ? alternate : regular)[orientation];
   return poses[Math.round(tilt) + 1];
}
