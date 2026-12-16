import type { ThreeElements } from "@react-three/fiber";
import type { Surface } from "../../../shared/surface";
import type { ChickenAnimation } from "../chicken/Chicken.types";

export type DuckAnimation = Exclude<ChickenAnimation, "crow">;
export type DuckProps = ThreeElements["group"] & { animation?: DuckAnimation; surface?: Surface; motion?: import("../../../shared/birdAnimation").BirdMotion };
