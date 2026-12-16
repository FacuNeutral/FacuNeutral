import VegetationInstances from "../../../shared/VegetationInstances";
import { CROP_GEOMETRIES, CROP_MATERIAL } from "./cropGeometry";
import type { CropPlantPlacement, CropPlantProps, CropPlantVariant } from "./CropPlant.types";

/** One draw call per species, including when the sandbox repeats a plant. */
export function CropPlantInstances({ variant, plants }: { variant: CropPlantVariant; plants: CropPlantPlacement[] }) {
   return <VegetationInstances name={`${variant}-plants`} geometry={CROP_GEOMETRIES[variant]} material={CROP_MATERIAL} placements={plants} />;
}

export function RoundLeafPlant({ id = "round-leaf-plant", ...props }: CropPlantProps) {
   return <CropPlantInstances variant="round-leaf" plants={[{ id, ...props }]} />;
}

export function LongLeafPlant({ id = "long-leaf-plant", ...props }: CropPlantProps) {
   return <CropPlantInstances variant="long-leaf" plants={[{ id, ...props }]} />;
}
