//* @type Component
//* @context Canvas
//* @utility Renders one model at the origin of the lab, grounded and scaled like the sandbox does.

import { forwardRef, useMemo } from "react";
import type { Group } from "three";
import type { ChickenAnimation } from "../../objects/entities/chicken/Chicken.types";
import Duck from "../../objects/entities/duck/Duck";
import type { DuckAnimation } from "../../objects/entities/duck/Duck.types";
import Chicken from "../../objects/entities/chicken/Chicken";
import Rooster from "../../objects/entities/chicken/Rooster";
import Farmer from "../../objects/entities/farmer/Farmer";
import type { FarmerAnimation } from "../../objects/entities/farmer/Farmer.types";
import { CropPlantInstances } from "../../objects/environmental/crops/CropPlants";
import type { CropPlantVariant } from "../../objects/environmental/crops/CropPlant.types";
import { RockInstances } from "../../objects/environmental/rock/Rock";
import { TreeInstances } from "../../objects/environmental/tree/Tree";
import { FlowersInstances } from "../../objects/environmental/flowers/Flowers";
import { HouseInstances } from "../../objects/primary/house/House";
import { NestingBoxInstances } from "../../objects/primary/nesting-box/NestingBox";
import { EnclosureInstances } from "../../objects/primary/enclosure/Enclosure";
import type { EnclosureVariant } from "../../objects/primary/enclosure/enclosureModel";
import CropCover from "../../objects/primary/crop-cover/CropCover";
import type { CropCoverAnimation } from "../../objects/primary/crop-cover/CropCover.types";
import SupplySystem from "../../scene/assemblies/SupplySystem";
import type { SupplyAnimation } from "../../objects/primary/supply-system/SupplySystem.types";
import type { SandboxSlot } from "../../ui/SandboxControls";
import { sandboxDimensions, sandboxGeometry, sandboxScale } from "../../scene/config/sandboxSizing";
import { geometryGroundHeight } from "../../shared/groundSupport";
import { vegetationAnimation } from "../../shared/vegetationMotion";
import type { RockVariant } from "../../objects/environmental/rock/rockModel";
import type { TreeVariant } from "../../objects/environmental/tree/treeModel";
import type { HouseVariant } from "../../objects/primary/house/houseModel";
import type { NestingBoxVariant } from "../../objects/primary/nesting-box/nestingBoxModel";

const LabModel = forwardRef<Group, { slot: SandboxSlot }>(function LabModel({ slot }, ref) {
   const scale = sandboxScale(slot);
   const y = useMemo(() => {
      const geometry = sandboxGeometry(slot);
      return (geometry ? geometryGroundHeight(geometry, 0, 0, scale, "flat", 1) : 0) + sandboxDimensions(slot).groundOffset * slot.size;
   }, [slot, scale]);
   const placements = [{ id: "lab-model", position: [0, y, 0] as [number, number, number], scale, animation: vegetationAnimation(slot.animation), windIntensity: slot.windIntensity }];
   const { object, variant, animation } = slot;

   return (
      <group ref={ref}>
         {object === "enclosure" && <EnclosureInstances variant={variant as EnclosureVariant} placements={placements} />}
         {object === "rock" && <RockInstances variant={variant as RockVariant} placements={placements} />}
         {object === "tree" && <TreeInstances variant={variant as TreeVariant} placements={placements} />}
         {object === "flowers" && <FlowersInstances placements={placements} />}
         {object === "house" && <HouseInstances variant={variant as HouseVariant} placements={placements} />}
         {object === "nesting-box" && <NestingBoxInstances variant={variant as NestingBoxVariant} placements={placements} />}
         {(object === "round-leaf" || object === "long-leaf") && <CropPlantInstances variant={object as CropPlantVariant} plants={placements} />}
         <group position={[0, y, 0]} scale={scale}>
            {object === "duck" && <Duck animation={(animation === "crow" ? "idle" : animation) as DuckAnimation} />}
            {object === "chicken" && variant !== "rooster" && <Chicken scale={1} id="lab-hen" animation={(animation === "crow" ? "idle" : animation) as ChickenAnimation} variant={variant === "white" ? "white" : "brown"} />}
            {object === "chicken" && variant === "rooster" && <Rooster scale={1} id="lab-rooster" animation={animation as ChickenAnimation} />}
            {object === "farmer" && <Farmer scale={1} id="lab-farmer" rotationY={-Math.PI / 2} animation={animation as FarmerAnimation} />}
            {object === "crop-cover" && <CropCover id="lab-crop-cover" variant={variant === "garden" ? "garden" : "bed"} animation={animation as CropCoverAnimation} />}
            {object === "supply-system" && <SupplySystem id="lab-supply" variant={variant === "corn" ? "corn" : "water"} animation={animation as SupplyAnimation} tankLevel={slot.tankLevel} containerLevel={slot.containerLevel} />}
         </group>
      </group>
   );
});

export default LabModel;
