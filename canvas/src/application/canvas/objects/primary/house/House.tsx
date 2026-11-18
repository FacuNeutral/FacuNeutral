import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { type HouseVariant } from "./houseModel";
import HouseInterior from "./HouseInterior";

export interface HouseProps extends EnvironmentModelProps { variant?: HouseVariant }

export function HouseInstances({ variant = "white-slate", placements, previewInside = false, revealId, keepLightsMounted }: { variant?: HouseVariant; placements: EnvironmentPlacement[]; previewInside?: boolean; revealId?: string; keepLightsMounted?: boolean }) {
   return <>{placements.map(placement => <HouseInterior key={placement.id} placement={placement} variant={variant} preview={previewInside} forceInside={placement.id === revealId} keepLightsMounted={keepLightsMounted} />)}</>;
}

export default function House({ id = "house", variant = "white-slate", ...props }: HouseProps) {
   return <HouseInstances variant={variant} placements={[{ id, ...props }]} />;
}
