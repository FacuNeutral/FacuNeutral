import { TankAndBase, SupplyContainer } from "../../objects/primary/supply-system/SupplySystem";
import { SUPPLY_TANK_X, SUPPLY_CONTAINER_X, SUPPLY_STEP_HEIGHT, SUPPLY_STEP_Z, SUPPLY_STEP_WIDTH, SUPPLY_STEP_DEPTH, type SupplySystemProps } from "../../objects/primary/supply-system/SupplySystem.types";

/** One selectable sandbox object composed of two independently reusable renderers. */
export default function SupplySystem({ variant = "water", tankLevel = 0.7, containerLevel = 0.7, animation = "manual", readLevel, readValve, position, scale = 1, rotationY = 0, id = "supply-system", onSelect }: SupplySystemProps) {
   return <group name={`${variant}-supply-system`} position={position} scale={scale} rotation={[0, rotationY, 0]}
      onClick={(event) => { if (onSelect) { event.stopPropagation(); onSelect(id); } }}>
      <TankAndBase position={[SUPPLY_TANK_X, 0, 0]} variant={variant} level={tankLevel} animation={animation} readLevel={readLevel} readValve={readValve} />
      <group position={[SUPPLY_CONTAINER_X, 0, SUPPLY_STEP_Z]} name="trough-step">
         <mesh position={[0, SUPPLY_STEP_HEIGHT - .035, 0]} castShadow receiveShadow>
            <boxGeometry args={[SUPPLY_STEP_WIDTH, .07, SUPPLY_STEP_DEPTH]} />
            <meshStandardMaterial color="#936345" roughness={.88} />
         </mesh>
         {[-1.49, 0, 1.49].map(x => <mesh key={x} position={[x, (SUPPLY_STEP_HEIGHT - .07) / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[.16, SUPPLY_STEP_HEIGHT - .07, .29]} />
            <meshStandardMaterial color="#62412d" roughness={.91} />
         </mesh>)}
      </group>
      <SupplyContainer position={[SUPPLY_CONTAINER_X, 0, 0]} variant={variant} level={containerLevel} animation={animation} readLevel={readLevel} />
   </group>;
}
