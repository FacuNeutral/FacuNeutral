import type { VegetationMotionProps } from "../../../shared/vegetationMotion";

export type CropPlantVariant = "round-leaf" | "long-leaf";

/** Y up, root at soil level; dimensions are in shared canvas world units. */
export interface CropPlantProps extends VegetationMotionProps {
   id?: string;
   position?: [number, number, number];
   rotationY?: number;
   scale?: number;
   onSelect?: (id: string) => void;
}

export interface CropPlantPlacement extends CropPlantProps {
   id: string;
}
