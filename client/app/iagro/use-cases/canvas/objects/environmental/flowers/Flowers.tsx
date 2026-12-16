import VegetationInstances from "../../../shared/VegetationInstances";
import type { VegetationMotionProps } from "../../../shared/vegetationMotion";
import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { FLOWERS_MODEL } from "./flowersModel";

export function FlowersInstances({ placements }: { placements: (EnvironmentPlacement & VegetationMotionProps)[] }) {
   return <VegetationInstances name="flowers-instances" geometry={FLOWERS_MODEL.geometry} material={FLOWERS_MODEL.material} placements={placements} />;
}

export default function Flowers({ id = "flowers", ...props }: EnvironmentModelProps & VegetationMotionProps) {
   return <FlowersInstances placements={[{ id, ...props }]} />;
}
