import type { SceneObject } from "../data/scenarioSchema";
import type { SandboxSlot } from "../ui/SandboxControls";
import { TREE_ANIMATIONS, treeAnimation } from "../objects/environmental/tree/Tree.animations";

import { FAN_SPEED_OPTIONS } from "../objects/primary/fan/Fan";
import { SENSOR_WIND_OPTIONS } from "../objects/primary/sensor/Sensor.types";

export function animationOptions(object: SceneObject["object"], variant?: string): { id: SandboxSlot["animation"]; label: string }[] {
   if (object === "sensor-02") return SENSOR_WIND_OPTIONS;
   if (object === "fan" || (object === "enclosure" && variant === "wall-fan")) return FAN_SPEED_OPTIONS;
   if (object === "tree" && variant !== "peach") return [...TREE_ANIMATIONS];
   if (object === "chicken" || object === "duck") return [
      { id: "idle", label: "Reposo" }, { id: "walk", label: "Caminar" }, { id: "peck", label: "Picotear" },
      { id: "sleep", label: "Dormir" }, { id: "flap", label: "Aletear" }, ...(object === "chicken" && variant === "rooster" ? [{ id: "crow" as const, label: "Cantar" }] : []),
   ];
   if (object === "farmer") return [
      { id: "idle", label: "Reposo" }, { id: "wave", label: "Saludar (3,2 s)" }, { id: "walk", label: "Caminar" }, { id: "relax", label: "Relajada" }, { id: "herding", label: "Arrear animales" },
      { id: "tablet-standing", label: "Leer tablet de pie" },
      { id: "computer", label: "Sentada frente al computador" },
      { id: "tablet-walk", label: "Caminar leyendo la tablet" },
      { id: "hold-chicken", label: "Abrazar gallina" },
      { id: "hold-chicken-walk", label: "Caminar abrazando gallina" },
   ];
   if (object === "supply-system") return [{ id: "manual", label: "Manual" }, { id: "fill", label: "Llenar" }, { id: "drain", label: "Vaciar" }, { id: "cycle", label: "Ciclo" }];
   if (object === "crop-cover") return [{ id: "covered", label: "Cubierto" }, { id: "rolled", label: "Enrollado" }, { id: "cover", label: "Cubrir (animación)" }, { id: "roll", label: "Enrollar (animación)" }];
   if (["tree", "flowers", "round-leaf", "long-leaf"].includes(object)) return [{ id: "static", label: "Brisa" }, { id: "strong-wind", label: "Viento fuerte" }];
   return [];
}
export function resolvedAnimation(o: Pick<SceneObject, "object" | "variant" | "animation">): SandboxSlot["animation"] {
   if (o.object === "tree" && o.variant !== "peach") return treeAnimation(o.animation);
   const options = animationOptions(o.object, o.variant);
   return options.find((a) => a.id === o.animation)?.id ?? options[0]?.id ?? "idle";
}
