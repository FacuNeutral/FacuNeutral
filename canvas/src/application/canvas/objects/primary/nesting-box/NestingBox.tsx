import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { NESTING_BOX_MODELS, type NestingBoxVariant } from "./nestingBoxModel";

export interface NestingBoxProps extends EnvironmentModelProps { variant?: NestingBoxVariant }

export function NestingBoxInstances({ variant = "soil", placements }: { variant?: NestingBoxVariant; placements: EnvironmentPlacement[] }) {
   return <EnvironmentInstances model={NESTING_BOX_MODELS[variant]} placements={placements} />;
}

export default function NestingBox({ id = "nesting-box", variant = "soil", ...props }: NestingBoxProps) {
   return <NestingBoxInstances variant={variant} placements={[{ id, ...props }]} />;
}
