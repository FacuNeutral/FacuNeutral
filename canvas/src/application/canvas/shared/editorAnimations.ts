import type { SceneObject } from "../data/scenarioSchema";
import type { SandboxSlot } from "../ui/SandboxControls";

export function animationOptions(object: SceneObject["object"], variant?: string): { id: SandboxSlot["animation"]; label: string }[] {
   if (object === "chicken") return [
      { id: "idle", label: "Reposo" }, { id: "walk", label: "Caminar" }, { id: "peck", label: "Picotear" },
      { id: "sleep", label: "Dormir" }, { id: "flap", label: "Aletear" }, ...(variant === "rooster" ? [{ id: "crow" as const, label: "Cantar" }] : []),
   ];
   if (object === "farmer") return [
      { id: "wait", label: "Espera" }, { id: "walk", label: "Caminar" }, { id: "run", label: "Correr" },
      { id: "jump", label: "Saltar" }, { id: "long-jump", label: "Salto largo" }, { id: "shoo", label: "Espantar" }, { id: "build", label: "Construir" },
   ];
   if (object === "supply-system") return [{ id: "manual", label: "Manual" }, { id: "fill", label: "Llenar" }, { id: "drain", label: "Vaciar" }, { id: "cycle", label: "Ciclo" }];
   if (object === "crop-cover") return [{ id: "covered", label: "Cubierto" }, { id: "rolled", label: "Enrollado" }, { id: "cover", label: "Cubrir (animación)" }, { id: "roll", label: "Enrollar (animación)" }];
   if (["tree", "flowers", "round-leaf", "long-leaf"].includes(object)) return [{ id: "static", label: "Brisa" }, { id: "strong-wind", label: "Viento fuerte" }];
   return [];
}
export function resolvedAnimation(o: Pick<SceneObject, "object" | "variant" | "animation">): SandboxSlot["animation"] {
   const options = animationOptions(o.object, o.variant);
   return options.find((a) => a.id === o.animation)?.id ?? options[0]?.id ?? "idle";
}
