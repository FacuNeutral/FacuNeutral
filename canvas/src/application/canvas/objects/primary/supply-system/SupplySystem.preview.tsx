import CanvasViewport from "../../../core/CanvasViewport";
import TimeOfDayLighting from "../../../environment/lighting/TimeOfDayLighting";
import SupplySystem from "../../../scene/assemblies/SupplySystem";
import { SupplyContainer, TankAndBase } from "./SupplySystem";
import type { SupplySystemProps } from "./SupplySystem.types";

/** Same camera/light rig for isolated tank, container, or combined assembly review. */
export default function SupplySystemPreview({ part = "assembly", ...props }: SupplySystemProps & { part?: "tank" | "container" | "assembly" }) {
   return <CanvasViewport>
      <TimeOfDayLighting hour={12} />
      {part === "assembly" ? <SupplySystem {...props} /> : part === "tank"
         ? <TankAndBase {...props} level={props.tankLevel} />
         : <SupplyContainer {...props} level={props.containerLevel} />}
   </CanvasViewport>;
}
