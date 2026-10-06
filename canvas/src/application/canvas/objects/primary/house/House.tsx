import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { HOUSE_MODELS, type HouseVariant } from "./houseModel";

export interface HouseProps extends EnvironmentModelProps { variant?: HouseVariant }

export function HouseInstances({ variant = "white-slate", placements }: { variant?: HouseVariant; placements: EnvironmentPlacement[] }) {
   return <EnvironmentInstances model={HOUSE_MODELS[variant]} placements={placements} />;
}

export default function House({ id = "house", variant = "white-slate", ...props }: HouseProps) {
   return <HouseInstances variant={variant} placements={[{ id, ...props }]} />;
}
