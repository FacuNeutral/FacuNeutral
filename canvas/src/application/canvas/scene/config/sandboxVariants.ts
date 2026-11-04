import type { EnclosureVariant } from "../../objects/primary/enclosure/enclosureModel";
import type { RockVariant } from "../../objects/environmental/rock/rockModel";
import type { TreeVariant } from "../../objects/environmental/tree/treeModel";
import type { SandboxObject, SandboxSlot } from "../../ui/SandboxControls";
import type { HouseVariant } from "../../objects/primary/house/houseModel";
import type { NestingBoxVariant } from "../../objects/primary/nesting-box/nestingBoxModel";
import type { CropCoverVariant } from "../../objects/primary/crop-cover/CropCover.types";
import { isVegetation } from "../../shared/vegetationMotion";
import { treeAnimation } from "../../objects/environmental/tree/Tree.animations";
import type { SupplyVariant } from "../../objects/primary/supply-system/SupplySystem.types";

export type SandboxVariant = EnclosureVariant | RockVariant | TreeVariant | HouseVariant | NestingBoxVariant | SupplyVariant | CropCoverVariant | "brown" | "white" | "black" | "rooster" | "tools-01" | "tools-02";

export const SANDBOX_VARIANTS: Partial<Record<SandboxObject, { id: SandboxVariant; label: string }[]>> = {
   enclosure: [{ id: "wall", label: "Pared" }, { id: "wall-window", label: "Pared con ventana" }, { id: "wall-fan", label: "Pared con ventilador" }, { id: "wall-corner", label: "Esquina de pared" }, { id: "fence", label: "Cerca" }, { id: "fence-corner", label: "Esquina de cerca" }, { id: "gate", label: "Portón" }, { id: "double-gate", label: "Puerta doble alta" }, { id: "metal-fence", label: "Reja metálica negra · 1 tile" }, { id: "metal-gate", label: "Puerta doble de reja · 2 tiles" }, { id: "wall-brick-broken", label: "Pared de ladrillo rota" }],
   "supply-system": [{ id: "water", label: "Agua" }, { id: "corn", label: "Silo de maíz" }],
   house: [{ id: "white-slate", label: "Blanca / pizarra" }, { id: "brick-terracotta", label: "Ladrillo / terracota" }],
   "nesting-box": [{ id: "soil", label: "Tierra" }, { id: "straw", label: "Nido de paja" }, { id: "eggs", label: "Nido con huevos" }],
   "crop-cover": [{ id: "bed", label: "Bancal de prueba" }, { id: "garden", label: "Franja del huerto" }],
   rock: [{ id: "plain", label: "Normal" }, { id: "moss", label: "Con musgo" }],
   tree: [{ id: "apple", label: "Manzano" }, { id: "peach", label: "Duraznero" }],
   chicken: [{ id: "brown", label: "Marrón" }, { id: "white", label: "Blanca" }, { id: "black", label: "Negra" }, { id: "rooster", label: "Gallo" }],
   tools: [{ id: "tools-01", label: "Soporte clásico (GLB)" }, { id: "tools-02", label: "Herramientas de mano (FBX)" }],
};

export function defaultSandboxVariant(object: SandboxObject): SandboxVariant | undefined {
   return SANDBOX_VARIANTS[object]?.[0].id;
}

/** Reset incompatible animation and variant state whenever the object changes. */
export function changeSandboxObject(slot: SandboxSlot, object: SandboxObject): SandboxSlot {
   return { ...slot, object, size: 1, variant: defaultSandboxVariant(object), animation: object === "sensor-02" ? "breeze" : object === "fan" ? "off" : object === "tree" ? "Gentle Breeze" : object === "supply-system" ? "manual" : object === "crop-cover" ? "covered" : isVegetation(object) ? "static" : "idle", windIntensity: undefined,
      tankLevel: object === "supply-system" ? 0.7 : undefined, containerLevel: object === "supply-system" ? 0.7 : undefined };
}

export function changeSandboxVariant(slot: SandboxSlot, variant: SandboxVariant): SandboxSlot {
   if (!SANDBOX_VARIANTS[slot.object]?.some((option) => option.id === variant)) return slot;
   const animation = slot.object === "enclosure" && variant === "wall-fan" ? "off" : slot.object === "tree"
      ? variant === "apple" ? treeAnimation(slot.animation) : treeAnimation(slot.animation) === "Strong Gusts" ? "strong-wind" : "static"
      : slot.object === "chicken" && variant !== "rooster" && slot.animation === "crow" ? "idle" : slot.animation;
   return { ...slot, variant, animation };
}
