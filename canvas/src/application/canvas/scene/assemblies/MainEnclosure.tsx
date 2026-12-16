import { useMemo, useState } from "react";
import { EnclosureInstances } from "../../objects/primary/enclosure/Enclosure";
import { ENCLOSURE_VARIANTS, enclosureModel, type EnclosureVariant } from "../../objects/primary/enclosure/enclosureModel";
import { MAIN_ENCLOSURE } from "../config/mainScene";
import { geometryGroundHeight } from "../../shared/groundSupport";
import type { TerrainRelief } from "../terrain/terrain.types";

export default function MainEnclosure({ relief = "flat", seed = 1 }: { relief?: TerrainRelief; seed?: number }) {
   const [opened, setOpened] = useState({ gate: true, "double-gate": true });
   const placements = useMemo(() => Object.fromEntries(ENCLOSURE_VARIANTS.map((variant) => [variant,
      MAIN_ENCLOSURE[variant].map((placement) => {
         const [x, , z] = placement.position!;
         const geometry = enclosureModel(variant, variant === "gate" || variant === "double-gate").geometry.clone();
         geometry.rotateY(placement.rotationY ?? 0);
         // Tile rims dip below ground level; embed solid walls to close that seam.
         const y = geometryGroundHeight(geometry, x, z, 1, relief, seed) - (variant.startsWith("wall") ? 0.05 : 0);
         geometry.dispose();
         return { ...placement, position: [x, y, z] as [number, number, number] };
      }),
   ])) as typeof MAIN_ENCLOSURE, [relief, seed]);
   return <group name="main-enclosure">
      {ENCLOSURE_VARIANTS.map((variant: EnclosureVariant) => {
         const gate = variant === "gate" || variant === "double-gate";
         return <EnclosureInstances key={variant} variant={variant} open={gate && opened[variant]} castShadow={false} receiveShadow={false}
            placements={placements[variant].map((placement) => ({ ...placement,
               onSelect: gate ? () => setOpened((current) => ({ ...current, [variant]: !current[variant] })) : undefined,
            }))} />;
      })}
   </group>;
}
