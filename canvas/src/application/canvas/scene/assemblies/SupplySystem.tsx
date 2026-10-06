import { TankAndBase, SupplyContainer } from "../../objects/primary/supply-system/SupplySystem";
import { SUPPLY_TANK_X, SUPPLY_CONTAINER_X, type SupplySystemProps } from "../../objects/primary/supply-system/SupplySystem.types";

/** One selectable sandbox object composed of two independently reusable renderers. */
export default function SupplySystem({ variant = "water", tankLevel = 0.7, containerLevel = 0.7, animation = "manual", position, scale = 1, rotationY = 0, id = "supply-system", onSelect }: SupplySystemProps) {
   return <group name={`${variant}-supply-system`} position={position} scale={scale} rotation={[0, rotationY, 0]}
      onClick={(event) => { if (onSelect) { event.stopPropagation(); onSelect(id); } }}>
      <TankAndBase position={[SUPPLY_TANK_X, 0, 0]} variant={variant} level={tankLevel} animation={animation} />
      <SupplyContainer position={[SUPPLY_CONTAINER_X, 0, 0]} variant={variant} level={containerLevel} animation={animation} />
   </group>;
}
