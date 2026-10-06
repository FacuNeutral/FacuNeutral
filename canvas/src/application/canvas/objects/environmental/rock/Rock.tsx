import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { ROCK_MODELS, type RockVariant } from "./rockModel";

export function RockInstances({ placements, variant = "plain" }: { placements: EnvironmentPlacement[]; variant?: RockVariant }) {
   return <EnvironmentInstances model={ROCK_MODELS[variant]} placements={placements} />;
}

export default function Rock({ id = "rock", variant = "plain", ...props }: EnvironmentModelProps & { variant?: RockVariant }) {
   return <RockInstances variant={variant} placements={[{ id, ...props }]} />;
}
