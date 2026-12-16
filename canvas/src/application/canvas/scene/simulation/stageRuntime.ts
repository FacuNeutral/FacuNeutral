import type { SceneObject, Scenario } from "../../data/scenarioSchema";
import type { EntityProfiles, Stage } from "../../data/stageSchema";
export const isBird = (o: SceneObject) => o.object === "chicken" || o.object === "duck";

/** Demonstration readings and setpoint; these never control physical equipment. */
export function ventilationAnimation(stage: Stage, elapsed: number) {
   const rule = stage.ventilation;
   if (!rule) return undefined;
   return elapsed < rule.automaticAfterSeconds || rule.ammoniaPpm >= rule.activationPpm ? "high" : "off";
}

export function entitySettings(o: SceneObject, profiles: EntityProfiles, stage?: Stage, elapsed = 0) {
   let id = profiles.assignments[o.id] ?? profiles.assignments[`${o.object}:${o.variant}`] ?? profiles.assignments[o.object];
   let animation: SceneObject["animation"], position: SceneObject["position"];
   for (const event of [...(stage?.events ?? [])].sort((a, b) => a.at - b.at)) {
      if (event.kind !== "entity" || event.at > elapsed || (event.target !== o.id && event.target !== o.object)) continue;
      if (event.profile && profiles.profiles[event.profile]) id = event.profile;
      if (event.animation) animation = event.animation;
      if (event.position) position = event.position as SceneObject["position"];
   }
   return { profile: id ? profiles.profiles[id] : undefined, animation, position };
}
export function applyStageEntities(scene: Scenario, profiles: EntityProfiles, stage?: Stage, elapsed = 0): Scenario {
   if (!stage?.scene) return scene;
   return { ...scene, objects: scene.objects.filter(o => !isBird(o) || !stage.birdIds || stage.birdIds.includes(o.id)).map(o => {
      const settings = entitySettings(o, profiles, stage, elapsed);
      const position = settings.position ?? o.position;
      const open = (stage.supplyRoutine || stage.stormRoutine || stage.entityRoutine || stage.airQualityShot) && o.object === "enclosure" && o.variant?.includes("gate") ? false : o.open;
      const animation = ((o.object === "fan" || (o.object === "enclosure" && o.variant === "wall-fan")) ? ventilationAnimation(stage, elapsed) : undefined)
         ?? settings.animation ?? (settings.profile && settings.profile.mode !== "bird" ? settings.profile.animation : o.animation);
      return position === o.position && open === o.open && animation === o.animation ? o : { ...o, position, open, animation };
   }) };
}
