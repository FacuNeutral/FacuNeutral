export const TREE_ANIMATIONS = [
   { id: "Gentle Breeze", label: "Gentle Breeze" },
   { id: "Strong Gusts", label: "Strong Gusts" },
] as const;

export type TreeAnimation = typeof TREE_ANIMATIONS[number]["id"];

/** Preserve wind choices in scenarios saved before the animated GLB replacement. */
export function treeAnimation(animation?: string): TreeAnimation {
   return animation === "Strong Gusts" || animation === "strong-wind" ? "Strong Gusts" : "Gentle Breeze";
}
