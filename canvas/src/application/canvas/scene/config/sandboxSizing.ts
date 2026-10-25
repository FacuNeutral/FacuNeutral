import { ENCLOSURE_MODELS, ENCLOSURE_VARIANTS, type EnclosureVariant } from "../../objects/primary/enclosure/enclosureModel";
import type { Box3 } from "three";
import { ROCK_DIMENSIONS } from "../../objects/environmental/rock/rockModel";
import { TREE_MODELS } from "../../objects/environmental/tree/treeModel";
import { FLOWERS_MODEL } from "../../objects/environmental/flowers/flowersModel";
import { CROP_GEOMETRIES } from "../../objects/environmental/crops/cropGeometry";
import { HOUSE_MODELS } from "../../objects/primary/house/houseModel";
import { NESTING_BOX_MODELS } from "../../objects/primary/nesting-box/nestingBoxModel";
import { cropCoverDimensions, type CropCoverVariant } from "../../objects/primary/crop-cover/CropCover.types";
import type { SandboxSlot } from "../../ui/SandboxControls";
import { SUPPLY_WORLD_DIMENSIONS } from "../../objects/primary/supply-system/SupplySystem.types";

export const MIN_OBJECT_SIZE = 0.25;
export const MAX_OBJECT_SIZE = 3;

function fitHeight(bounds: Box3, height: number) {
   const scale = height / (bounds.max.y - bounds.min.y);
   return { scale, height, width: (bounds.max.x - bounds.min.x) * scale, depth: (bounds.max.z - bounds.min.z) * scale, groundOffset: -bounds.min.y * scale };
}

/** Design estimates in meters: a common physical scale instead of a tile-sized animal. */
export function sandboxDimensions(slot: Pick<SandboxSlot, "object" | "variant">) {
   switch (slot.object) {
      case "enclosure": {
         const variant = ENCLOSURE_VARIANTS.includes(slot.variant as EnclosureVariant) ? slot.variant as EnclosureVariant : "fence";
         const bounds = ENCLOSURE_MODELS[variant].geometry.boundingBox!;
         return fitHeight(bounds, bounds.max.y - bounds.min.y);
      }
      case "supply-system": return SUPPLY_WORLD_DIMENSIONS;
      case "path-lantern": return { scale: 1, height: 0.845, width: 0.37, depth: 0.37, groundOffset: 0 };
      case "crop-cover": return cropCoverDimensions(slot.variant === "garden" ? "garden" as CropCoverVariant : "bed");
      case "rock": return ROCK_DIMENSIONS[slot.variant === "moss" ? "moss" : "plain"];
      case "tree": return slot.variant === "peach" ? fitHeight(TREE_MODELS.peach.geometry.boundingBox!, 3.8)
         : { scale: 1, height: 3.8, width: 2.7175, depth: 3.1734, groundOffset: 0 };
      case "flowers": return fitHeight(FLOWERS_MODEL.geometry.boundingBox!, 0.35);
      case "round-leaf": return fitHeight(CROP_GEOMETRIES["round-leaf"].boundingBox!, 0.45);
      case "long-leaf": return fitHeight(CROP_GEOMETRIES["long-leaf"].boundingBox!, 0.65);
      case "house": {
         const bounds = HOUSE_MODELS["white-slate"].geometry.boundingBox!;
         return fitHeight(bounds, bounds.max.y - bounds.min.y);
      }
      case "nesting-box": return fitHeight(NESTING_BOX_MODELS.soil.geometry.boundingBox!, 0.18);
      // The farmer GLB is normalized to one meter and rendered with an inner 2.3 factor.
      case "farmer": return { scale: 1.7 / 2.3, height: 1.7, width: 0.65, depth: 0.6, groundOffset: 0 };
      case "chicken": return slot.variant === "rooster"
         ? { scale: 0.60 / 1.85, height: 0.60, width: 0.65, depth: 0.35, groundOffset: 0 }
         : { scale: 0.45, height: 0.45, width: 0.45 * 0.614 / 0.95, depth: 0.45 * 0.894 / 0.95, groundOffset: 0 };
      case "duck": return { scale: 0.6, height: 0.6, width: 0.6 * 10026 / 14599, depth: 0.6 * 16383 / 14599, groundOffset: 0 };
      case "cube": return { scale: 1, height: 1, width: 1, depth: 1, groundOffset: 0 };
      case "bags-chest": return { scale: 1, height: 1.18, width: 1.00, depth: 0.94, groundOffset: 0 };
      case "chicken-cage": return { scale: 1, height: 0.62, width: 1.00, depth: 0.67, groundOffset: 0 };
      case "feathers-bag": return { scale: 1, height: 0.92, width: 0.91, depth: 1.00, groundOffset: 0 };
      case "rack": return { scale: 1, height: 0.98, width: 0.97, depth: 0.46, groundOffset: 0 };
      case "straw-stack": return { scale: 1, height: 0.95, width: 1.00, depth: 1.00, groundOffset: 0 };
      case "tools": return slot.variant === "tools-02"
         ? { scale: 1, height: 1.00, width: 0.85, depth: 0.50, groundOffset: 0 }
         : { scale: 1, height: 1.00, width: 0.39, depth: 0.82, groundOffset: 0 };
      case "fan": return { scale: 1, height: 1, width: 1, depth: 0.34, groundOffset: 0 };
      case "sensor-01": return { scale: 1, height: 1, width: 0.318, depth: 0.7112, groundOffset: 0 };
      case "sensor-camera": return { scale: 1, height: .43, width: .72, depth: .4, groundOffset: 0 };
      case "sensor-02": return { scale: 1, height: 1, width: 0.30, depth: 0.42, groundOffset: 0 };
      case "none": return { scale: 1, height: 0, width: 0, depth: 0, groundOffset: 0 };
   }
}

export function objectSize(slot: Pick<SandboxSlot, "size">) {
   return Math.min(MAX_OBJECT_SIZE, Math.max(MIN_OBJECT_SIZE, Number.isFinite(slot.size) ? slot.size : 1));
}

export function sandboxScale(slot: SandboxSlot) {
   return sandboxDimensions(slot).scale * objectSize(slot);
}

export function sandboxGeometry(slot: Pick<SandboxSlot, "object" | "variant">) {
   switch (slot.object) {
      case "enclosure": return ENCLOSURE_MODELS[ENCLOSURE_VARIANTS.includes(slot.variant as EnclosureVariant) ? slot.variant as EnclosureVariant : "fence"].geometry;
      case "rock": return undefined;
      case "tree": return slot.variant === "peach" ? TREE_MODELS.peach.geometry : undefined;
      case "flowers": return FLOWERS_MODEL.geometry;
      case "round-leaf": return CROP_GEOMETRIES["round-leaf"];
      case "long-leaf": return CROP_GEOMETRIES["long-leaf"];
      case "house": return HOUSE_MODELS[slot.variant === "brick-terracotta" ? "brick-terracotta" : "white-slate"].geometry;
      case "nesting-box": return NESTING_BOX_MODELS[slot.variant === "straw" ? "straw" : slot.variant === "eggs" ? "eggs" : "soil"].geometry;
      default: return undefined;
   }
}
