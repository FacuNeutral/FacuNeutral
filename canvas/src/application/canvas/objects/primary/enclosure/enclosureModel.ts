import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, Path, Shape, TorusGeometry, Vector3 } from "three";
import { PrimaryBuilder, createPrimaryModel } from "../primaryGeometry";
import { buildMetalEnclosure, METAL_GATE_HINGE } from "./metalEnclosureModel";
import { buildBrickWallBroken } from "./brickWallBrokenModel";

export const ENCLOSURE_VARIANTS = ["wall", "wall-window", "wall-fan", "wall-corner", "fence", "fence-corner", "gate", "double-gate", "metal-fence", "metal-gate", "wall-brick-broken"] as const;
export type EnclosureVariant = typeof ENCLOSURE_VARIANTS[number];
export const ENCLOSURE_SPAN = 3;
export const ENCLOSURE_WOOD_COLOR = "#cb702a";
export const ENCLOSURE_WOOD_EDGE_COLOR = "#ed963f";
const wood = ENCLOSURE_WOOD_COLOR, edge = ENCLOSURE_WOOD_EDGE_COLOR, cream = "#e6cda2", iron = "#606a70";

function buildEnclosure(variant: EnclosureVariant) {
   if (variant === "wall-brick-broken") return buildBrickWallBroken();
   if (variant === "metal-fence" || variant === "metal-gate") return buildMetalEnclosure(variant === "metal-gate");
   if (variant === "double-gate") return buildDoubleGate();
   const b = new PrimaryBuilder();
   const wall = variant.startsWith("wall");
   const height = wall ? 2.4 : 1.16;
   const post = (x: number, z: number, name: string) => {
      const shape = new BoxGeometry(0.24, height - 0.06, 0.24, 1, 5, 1);
      shape.translate(x, (height - 0.06) / 2, z);
      b.add(`${name}-timber`, shape, wood, 0.09);
      b.profile(`${name}-cap`, [[-0.12, 0], [0.12, 0], [0.105, 0.06], [-0.105, 0.06]], 0.24,
         [x, height - 0.06, z - 0.12], edge);
      for (const y of [0.23, height - 0.44]) {
         // Fences and gates carry bolts on the posts' faces; gates also add the opposite side (-x), walls keep the front pair.
         const sides = wall ? [0, 1] : variant === "gate" ? [0, 1, 2, 3] : [0, 1, 2];
         for (const side of sides) {
            const bolt = new CylinderGeometry(0.052, 0.061, 0.025, 8);
            if (side === 0) { bolt.rotateX(Math.PI / 2); bolt.translate(x, y, z + 0.131); }
            else if (side === 1) { bolt.rotateZ(Math.PI / 2); bolt.translate(x + 0.131, y, z); }
            else if (side === 2) { bolt.rotateX(Math.PI / 2); bolt.translate(x, y, z - 0.131); }
            else { bolt.rotateZ(-Math.PI / 2); bolt.translate(x - 0.131, y, z); }
            b.add(`${name}-bolt-${y}-${side}`, bolt, iron, 0.025);
         }
      }
   };
   // The center-to-center span matches two terrain tiles; endpoints share posts in assemblies.
   const section = (corner: boolean) => {
      const transform = (geometry: BoxGeometry) => {
         if (corner) { geometry.translate(1.5, 0, 0); geometry.rotateY(-Math.PI / 2); geometry.translate(1.5, 0, 0); }
         return geometry;
      };
      if (wall) {
         if (variant === "wall-window") {
            // Preserve the existing plaster finish around a real, unobstructed window opening.
            for (const [name, width, height, x, y] of [
               ["lower", 2.76, 0.83, 0, 0.415], ["upper", 2.76, 0.25, 0, 1.955],
               ["left", 0.552, 1, -1.104, 1.33], ["right", 0.552, 1, 1.104, 1.33],
            ] as const) {
               const panel = new BoxGeometry(width, height, 0.14, Math.max(1, Math.round(width / 0.345)), Math.max(1, Math.round(height / 0.416)), 1);
               panel.translate(x, y, 0);
               b.add(`window-${name}-plaster`, panel, cream, 0.035);
            }
            for (const x of [-0.828, 0.828]) b.box(`window-jamb-${x}`, [0.12, 1.12, 0.24], [x, 1.33, 0], wood);
            for (const y of [0.83, 1.83]) b.box(`window-frame-${y}`, [1.776, 0.12, 0.24], [0, y, 0], edge);
            b.box("window-sill", [1.9, 0.09, 0.34], [0, 0.745, 0], edge);
            b.box("window-mullion", [0.055, 0.88, 0.16], [0, 1.33, 0], wood);
         } else if (variant === "wall-fan") {
            // Precompensate the wall kit's Y scale to keep the opening and collar circular.
            const panel = new Shape();
            panel.moveTo(-1.38, 0); panel.lineTo(1.38, 0);
            panel.lineTo(1.38, 2.08); panel.lineTo(-1.38, 2.08); panel.closePath();
            const hole = new Path();
            // Recess the plaster behind the sleeve: coincident bore surfaces cause striped z-fighting.
            hole.absarc(0, 0, 0.575, 0, Math.PI * 2, true);
            const holePoints = hole.getPoints(64).map((point) => { point.y = (point.y + 0.9) / 0.8; return point; });
            panel.holes.push(new Path(holePoints));
            const plaster = new ExtrudeGeometry(panel, { depth: 0.14, bevelEnabled: false, curveSegments: 64 });
            plaster.translate(0, 0, -0.07);
            b.add("fan-perforated-plaster", plaster, cream, 0.035);
            const collar = new Shape();
            collar.absarc(0, 0, 0.64, 0, Math.PI * 2, false);
            const bore = new Path(); bore.absarc(0, 0, 0.56, 0, Math.PI * 2, true);
            collar.holes.push(bore);
            const sleeve = new ExtrudeGeometry(collar, { depth: 0.22, bevelEnabled: false, curveSegments: 48 });
            sleeve.scale(1, 1 / 0.8, 1); sleeve.translate(0, 0.9 / 0.8, -0.11);
            b.add("fan-gray-collar", sleeve, "#7c8386", 0.025);
            for (let i = 0; i < 6; i++) {
               const angle = i * Math.PI / 3;
               for (const side of [-1, 1]) {
                  const bolt = new CylinderGeometry(0.026, 0.03, 0.018, 8);
                  bolt.rotateX(Math.PI / 2); bolt.scale(1, 1 / 0.8, 1);
                  bolt.translate(Math.cos(angle) * 0.602, (0.9 + Math.sin(angle) * 0.602) / 0.8, side * 0.119);
                  b.add(`fan-collar-bolt-${i}-${side}`, bolt, iron);
               }
            }
         } else {
            const panel = new BoxGeometry(2.76, 2.08, 0.14, 8, 5, 1);
            panel.translate(0, 1.04, 0);
            b.add(corner ? "return-plaster" : "plaster", transform(panel), cream, 0.035);
         }
         const rail = new BoxGeometry(2.8, 0.22, 0.23, 7, 1, 1);
         rail.translate(0, 2.19, 0);
         b.add(corner ? "return-wall-cap" : "wall-cap", transform(rail), edge, 0.06);
      } else {
         for (const [index, y] of [0.32, 0.81].entries()) {
            const rail = new BoxGeometry(2.8, 0.32, 0.14, 8, 1, 1);
            rail.translate(0, y, 0);
            b.add(`${corner ? "return-" : ""}rail-${index}`, transform(rail), wood, 0.085);
            const lip = new BoxGeometry(2.8, 0.024, 0.15);
            lip.translate(0, y + 0.156, 0);
            b.add(`${corner ? "return-" : ""}rail-bevel-${index}`, transform(lip), edge, 0.02);
         }
      }
   };
   post(-1.5, 0, "start-post"); post(1.5, 0, "end-post");
   if (variant === "gate") {
      b.box("gate-rear-upper-brace", [2.72, 0.12, 0.09], [0, 0.86, -0.1], wood);
      b.box("gate-rear-lower-brace", [2.72, 0.12, 0.09], [0, 0.28, -0.1], wood);
      for (let i = 0; i < 8; i++) {
         const plank = new BoxGeometry(0.328, 0.96, 0.15, 1, 5, 1);
         plank.translate(-1.185 + i * 0.339, 0.59, 0);
         b.add(`gate-plank-${i}`, plank, i % 3 === 0 ? edge : wood, 0.07);
      }
      for (const y of [0.29, 0.88]) {
         b.box(`hinge-strap-${y}`, [0.57, 0.1, 0.045], [-1.15, y, 0.103], iron);
         const barrel = new CylinderGeometry(0.046, 0.046, 0.16, 8);
         barrel.translate(-1.4, y, 0.13); b.add(`hinge-barrel-${y}`, barrel, iron);
         for (const x of [-1.3, -1.02]) {
            const pin = new CylinderGeometry(0.025, 0.025, 0.015, 6);
            pin.rotateX(Math.PI / 2); pin.translate(x, y, 0.134); b.add(`hinge-pin-${x}-${y}`, pin, "#a1abb0");
         }
      }
      b.box("latch-plate", [0.24, 0.15, 0.045], [1.16, 0.73, 0.11], iron);
      const ring = new TorusGeometry(0.1, 0.022, 5, 12);
      ring.translate(1.16, 0.59, 0.155); b.add("latch-ring", ring, "#7e898e");
   } else {
      section(false);
      if (variant.endsWith("corner")) { section(true); post(1.5, 3, "return-post"); }
   }
   const model = b.finish(`enclosure-${variant}`, "assets/reference-render/objetcs/templetes/03-walls-and-fences.png");
   if (wall) {
      model.geometry.scale(1, 0.8, 1);
      model.geometry.computeBoundingBox(); model.geometry.computeBoundingSphere();
   }
   return model;
}

/** Three-meter opening, two wall-height leaves with opposing side hinges. */
function buildDoubleGate() {
   const b = new PrimaryBuilder();
   for (const x of [-1.5, 1.5]) {
      const name = x < 0 ? "start-post" : "end-post";
      b.box(`${name}-timber`, [0.26, 1.86, 0.26], [x, 0.93, 0], wood);
      b.profile(`${name}-cap`, [[-0.13, 0], [0.13, 0], [0.11, 0.06], [-0.11, 0.06]], 0.26, [x, 1.86, -0.13], edge);
   }
   for (const side of [-1, 1]) {
      const name = side < 0 ? "left" : "right";
      const center = side * 0.75;
      for (let i = 0; i < 4; i++) {
         const plank = new BoxGeometry(0.344, 1.744, 0.18, 1, 7, 1);
         plank.translate(center - 0.5265 + i * 0.351, 0.952, 0);
         b.add(`double-${name}-plank-${i}`, plank, i % 3 === 0 ? edge : wood, 0.07);
      }
      for (const y of [0.368, 1.536]) {
         b.box(`double-${name}-brace-${y}`, [1.4, 0.16, 0.09], [center, y, -0.12], wood);
         b.box(`double-${name}-strap-${y}`, [0.48, 0.14, 0.045], [side * 1.12, y, 0.123], iron);
         const barrel = new CylinderGeometry(0.055, 0.055, 0.21, 8);
         barrel.translate(side * 1.35, y, 0.14);
         b.add(`double-${name}-hinge-${y}`, barrel, iron);
         for (const offset of [0.12, 0.3]) {
            const pin = new CylinderGeometry(0.031, 0.031, 0.02, 6);
            pin.rotateX(Math.PI / 2); pin.translate(side * (1.35 - offset), y, 0.157);
            b.add(`double-${name}-pin-${y}-${offset}`, pin, "#a1abb0");
         }
      }
      b.box(`double-${name}-diagonal-brace`, [0.14, 1.87, 0.09], [center, 0.96, -0.12], wood, [0, 0, side * 0.62]);
      b.box(`double-${name}-handle-plate`, [0.18, 0.22, 0.035], [side * 0.22, 0.912, 0.119], iron);
      const ring = new TorusGeometry(0.105, 0.025, 5, 12);
      ring.translate(side * 0.22, 0.816, 0.16); b.add(`double-${name}-handle`, ring, "#7e898e");
   }
   return b.finish("enclosure-double-gate", "User-requested wall-height double gate extending the supplied enclosure kit");
}

export const ENCLOSURE_MODELS = Object.fromEntries(ENCLOSURE_VARIANTS.map((variant) => [variant, buildEnclosure(variant)])) as Record<EnclosureVariant, ReturnType<typeof buildEnclosure>>;
// Glass shares one geometry/material pair and never casts an opaque shadow.
const glassGeometry = new BoxGeometry(1.536, 0.704, 0.018);
glassGeometry.translate(0, 1.064, 0);
glassGeometry.computeBoundingBox(); glassGeometry.computeBoundingSphere();
export const WINDOW_GLASS_MODEL = {
   name: "enclosure-window-glass", geometry: glassGeometry,
   material: new MeshStandardMaterial({ color: "#e5f6ff", transparent: true, opacity: 0.13,
      roughness: 0.08, metalness: 0, depthWrite: false }),
   source: "Procedural clear glass for the wooden window frame",
};
export const createEnclosureModel = (variant: EnclosureVariant) => {
   const root = createPrimaryModel(ENCLOSURE_MODELS[variant]);
   if (variant === "wall-window") {
      const glass = new Mesh(WINDOW_GLASS_MODEL.geometry, WINDOW_GLASS_MODEL.material);
      glass.name = WINDOW_GLASS_MODEL.name;
      root.children[0].add(glass);
   }
   return root;
};

/** Rotate only the leaves from their closed pose; posts and shared geometry stay fixed. */
export function poseGate(geometry: BufferGeometry, closed: BufferGeometry, variant: "gate" | "double-gate" | "metal-gate", progress: number) {
   const source = closed.getAttribute("position"), positions = geometry.getAttribute("position");
   const point = new Vector3(), axis = new Vector3(0, 1, 0);
   const angle = Math.max(0, Math.min(1, progress)) * Math.PI / 2;
   for (const part of closed.userData.parts as { name: string; start: number; count: number }[]) {
      if (part.name.includes("post") || part.name.startsWith("fixed-")) continue;
      const side = variant === "metal-gate" ? (part.name.startsWith("metal-left") ? -1 : 1)
         : variant !== "double-gate" || part.name.startsWith("double-left") ? -1 : 1;
      const hingeX = variant === "metal-gate" ? side * METAL_GATE_HINGE : variant === "gate" ? -1.4 : side * 1.35;
      for (let i = part.start; i < part.start + part.count; i++) {
         point.fromBufferAttribute(source, i);
         point.x -= hingeX;
         point.applyAxisAngle(axis, side * angle);
         point.x += hingeX;
         positions.setXYZ(i, point.x, point.y, point.z);
      }
   }
   positions.needsUpdate = true;
   geometry.computeVertexNormals();
   geometry.computeBoundingBox();
   geometry.computeBoundingSphere();
}

/** Swing the plank leaf around its hinge while keeping both grounded posts fixed. */
function openGate() {
   const model = buildEnclosure("gate");
   poseGate(model.geometry, ENCLOSURE_MODELS.gate.geometry, "gate", 1);
   model.name = "enclosure-open-gate";
   model.geometry.computeVertexNormals();
   model.geometry.computeBoundingBox();
   model.geometry.computeBoundingSphere();
   return model;
}
export const OPEN_GATE_MODEL = openGate();

function openDoubleGate() {
   const model = buildDoubleGate();
   poseGate(model.geometry, ENCLOSURE_MODELS["double-gate"].geometry, "double-gate", 1);
   model.name = "enclosure-open-double-gate";
   model.geometry.computeVertexNormals(); model.geometry.computeBoundingBox(); model.geometry.computeBoundingSphere();
   return model;
}
export const OPEN_DOUBLE_GATE_MODEL = openDoubleGate();
const openMetalGate = buildMetalEnclosure(true);
poseGate(openMetalGate.geometry, ENCLOSURE_MODELS["metal-gate"].geometry, "metal-gate", 1);
export const OPEN_METAL_GATE_MODEL = openMetalGate;
export const enclosureModel = (variant: EnclosureVariant, open = false) => open && variant === "gate" ? OPEN_GATE_MODEL
   : open && variant === "double-gate" ? OPEN_DOUBLE_GATE_MODEL
   : open && variant === "metal-gate" ? OPEN_METAL_GATE_MODEL : ENCLOSURE_MODELS[variant];

export const CORRAL_WALL_HEIGHT = 2.65;
// The outside of the collar and the top of the window trim share one elevation.
export const CORRAL_FAN_CENTER = 2.25 - .64;
const shelteredModels = new Map<EnclosureVariant, ReturnType<typeof buildEnclosure>>();
const cutawayModels = new Map<EnclosureVariant, ReturnType<typeof buildEnclosure>>();

/** Board-built corral fronts have a finished low sill in the interior view. */
function buildCorralBoards(variant: EnclosureVariant, cutaway: boolean) {
   const b = new PrimaryBuilder();
   const height = CORRAL_WALL_HEIGHT * (cutaway ? .15 : 1);
   const timber = wood, trim = edge;
   const boards = ["#cb702a", "#bb6024", "#da8034", "#c16a29"];
   const section = (corner: boolean) => {
      const box = (name: string, size: [number, number, number], position: [number, number, number], color: string, variation = .025) => {
         const geometry = new BoxGeometry(...size);
         geometry.translate(...position);
         if (corner) { geometry.rotateY(-Math.PI / 2); geometry.translate(1.5, 0, 1.5); }
         b.add(`${corner ? "return-" : ""}${name}`, geometry, color, variation);
      };
      for (let i = 0; i < 10; i++) {
         const x = -1.38 + (i + .5) * .276;
         const lo = x - .132, hi = x + .132, top = height - .06;
         const color = boards[i % boards.length];
         if (variant === "wall-fan" && hi > -.575 && lo < .575) {
            // Split each board around the original circular bore without covering the fan.
            const left = Math.max(lo, -.575), right = Math.min(hi, .575);
            for (const [a, c] of [[lo, left], [right, hi]]) if (c > a) box(`fan-board-edge-${i}-${a}`, [c - a, top, .13], [(a + c) / 2, top / 2, 0], color);
            const lower: [number, number][] = [[left, 0], [right, 0]];
            const upper: [number, number][] = [[right, top], [left, top]];
            for (let step = 0; step <= 12; step++) {
               const lx = right - (right - left) * step / 12;
               const ux = left + (right - left) * step / 12;
               lower.push([lx, CORRAL_FAN_CENTER - Math.sqrt(Math.max(0, .575 ** 2 - lx ** 2))]);
               upper.push([ux, CORRAL_FAN_CENTER + Math.sqrt(Math.max(0, .575 ** 2 - ux ** 2))]);
            }
            b.profile(`fan-board-lower-${i}`, lower, .13, [0, 0, -.065], color);
            b.profile(`fan-board-upper-${i}`, upper, .13, [0, 0, -.065], color);
         } else if (variant === "wall-window" && hi > -1.05 && lo < 1.05) {
            const left = Math.max(lo, -1.05), right = Math.min(hi, 1.05);
            for (const [a, c] of [[lo, left], [right, hi]]) if (c > a) box(`window-board-edge-${i}-${a}`, [c - a, top, .13], [(a + c) / 2, top / 2, 0], color);
            box(`window-board-lower-${i}`, [right - left, .75, .13], [(left + right) / 2, .375, 0], color);
            box(`window-board-upper-${i}`, [right - left, top - 2.15, .13], [(left + right) / 2, (top + 2.15) / 2, 0], color);
         } else box(`vertical-board-${i}`, [.264, top, .13], [x, top / 2, 0], color);
      }
      const opening = variant === "wall-fan" || variant === "wall-window";
      for (const x of opening ? [-1.5, 1.5] : [-1.5, 0, 1.5]) {
         // The center stud stops below the cap; shared end posts use a uniform finish.
         const studHeight = x === 0 ? height - .07 : height;
         box(`stud-${x}`, [x === 0 ? .12 : .24, studHeight, .24], [x, studHeight / 2, 0], timber, 0);
      }
      for (const y of cutaway ? [.07] : opening ? [.12, height - .15] : [.12, 1.12, height - .15]) {
         box(`cross-rail-${y}`, [2.8, cutaway ? .09 : .14, .10], [0, y, -.115], trim);
      }
      // Fit between end posts so adjacent bays and perpendicular corners never overlap.
      box("finished-top-cap", [2.756, .07, .28], [0, height - .035, 0], trim);
   };
   section(false);
   if (variant === "fence-corner" || variant === "wall-corner") section(true);
   if (variant === "wall-window") {
      for (const x of [-1.10, 1.10]) b.box(`large-window-jamb-${x}`, [.10, 1.60, .24], [x, 1.45, 0], trim);
      for (const y of [.70, 2.20]) b.box(`large-window-frame-${y}`, [2.30, .10, .24], [0, y, 0], trim);
      b.box("large-window-sill", [2.40, .08, .34], [0, .63, 0], trim);
   }
   if (variant === "wall-fan") {
      const source = ENCLOSURE_MODELS[variant].geometry;
      for (const part of source.userData.parts as { name: string; start: number; count: number }[]) {
         if (!/^(fan-(gray-collar|collar-bolt)|window-(jamb|frame|sill|mullion))/.test(part.name)) continue;
         const geometry = new BufferGeometry();
         for (const name of ["position", "normal"]) {
            const attribute = source.getAttribute(name);
            geometry.setAttribute(name, new Float32BufferAttribute(attribute.array.slice(part.start * 3, (part.start + part.count) * 3), 3));
         }
         geometry.translate(0, CORRAL_FAN_CENTER - .9, 0);
         b.add(part.name, geometry, variant === "wall-fan" ? "#7c8386" : trim, .025);
      }
   }
   const model = b.finish(`enclosure-${variant}-sheltered${cutaway ? "-cutaway" : ""}`, "Vertical timber boards, spaced joints and exposed framing from the user's reference");
   model.material.userData.corralPaint = "walls";
   return model;
}

export function cutawayEnclosureModel(variant: EnclosureVariant) {
   let model = cutawayModels.get(variant);
   if (!model) { model = buildCorralBoards(variant, true); cutawayModels.set(variant, model); }
   return model;
}

/** Keep authored fence/gate identities and hardware; extend only the corral kit. */
export function shelteredEnclosureModel(variant: EnclosureVariant) {
   const cached = shelteredModels.get(variant);
   if (cached) return cached;
   if (variant === "fence" || variant === "fence-corner" || variant.startsWith("wall")) {
      const model = buildCorralBoards(variant, false);
      shelteredModels.set(variant, model);
      return model;
   }
   const source = ENCLOSURE_MODELS[variant];
   const geometry = source.geometry.clone();
   const positions = geometry.getAttribute("position");
   const height = source.geometry.boundingBox!.max.y;
   const factor = CORRAL_WALL_HEIGHT / height;
   const wall = variant.startsWith("wall");
   for (const part of geometry.userData.parts as { name: string; start: number; count: number }[]) {
      let min = Infinity, max = -Infinity;
      for (let i = part.start; i < part.start + part.count; i++) { min = Math.min(min, positions.getY(i)); max = Math.max(max, positions.getY(i)); }
      const center = (min + max) / 2;
      for (let i = part.start; i < part.start + part.count; i++) {
         const y = positions.getY(i);
         // Openings and fan mounts retain their original dimensions and elevation.
         const next = wall ? y + Math.max(0, y - 1.6) / (height - 1.6) * (CORRAL_WALL_HEIGHT - height)
            : /timber|plank|diagonal-brace/.test(part.name) ? y * factor
            : y + center * (factor - 1);
         positions.setY(i, next);
      }
   }
   geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
   const material = source.material.clone();
   material.userData.corralPaint = "walls";
   const result = { ...source, name: `${source.name}-sheltered`, geometry, material };
   shelteredModels.set(variant, result);
   return result;
}

const sash = new PrimaryBuilder();
export const WINDOW_MOTOR_CABLE = [.90, 2.54, .19] as const;
for (const x of [-.525, .525]) sash.box(`sash-stile-${x}`, [.045, 1.40, .055], [x, .70, 0], edge);
for (const y of [.025, 1.375]) sash.box(`sash-rail-${y}`, [1.05, .05, .055], [0, y, 0], edge);
sash.box("metal-window-handle", [.022, .14, .035], [.45, .70, .04], "#494b49");
export const CORRAL_WINDOW_SASH = sash.finish("corral-sliding-window-sash", "Half-width sliding timber and glass sash");
CORRAL_WINDOW_SASH.material.userData.corralPaint = "walls";
export const CORRAL_WINDOW_GLASS = new MeshStandardMaterial({ color: "#b9dce2", roughness: .12, metalness: .12, transparent: true, opacity: .23, depthWrite: false });
export const CORRAL_WINDOW_PANE = new BoxGeometry(1.00, 1.30, .012);

const screen = new PrimaryBuilder();
for (let x = -1.04; x <= 1.05; x += .105) screen.box(`metal-screen-vertical-${x}`, [.008, 1.40, .008], [x, .70, 0], "#575952");
for (let y = 0; y <= 1.40; y += .10) screen.box(`metal-screen-horizontal-${y}`, [2.10, .008, .008], [0, y, 0], "#575952");
export const CORRAL_WINDOW_SCREEN = screen.finish("corral-exterior-window-screen", "Fine fixed metal mesh mounted outside the glass");
