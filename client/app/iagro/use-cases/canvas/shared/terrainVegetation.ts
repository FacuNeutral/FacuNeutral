export const VEGETATION_TYPES = ["tall-grass", "tomatoes", "wheat", "meadow", "sunflowers", "daisies", "dandelions", "seed-heads", "cosmos", "blue-flowers", "clover", "flower-spikes", "poppies", "sunflowers-dirt"] as const;
export type TerrainVegetation = typeof VEGETATION_TYPES[number];
export type VegetationStage = 0 | 1 | 2 | 3;
export const VEGETATION_LABELS: Record<TerrainVegetation, string> = {
   "tall-grass": "Pasto silvestre", tomatoes: "Tomateras", wheat: "Trigo seco", meadow: "Pradera de flores",
   sunflowers: "Girasoles", daisies: "Margaritas", dandelions: "Dientes de león", "seed-heads": "Dientes de león · semillas",
   cosmos: "Cosmos rosados", "blue-flowers": "Flores azules", clover: "Trébol rosado", "flower-spikes": "Espigas violetas", poppies: "Amapolas", "sunflowers-dirt": "Girasoles grandes · tierra",
};
export function isTerrainVegetation(value: string): value is TerrainVegetation {
   return (VEGETATION_TYPES as readonly string[]).includes(value);
}
export function vegetationStages(type: string): readonly string[] | undefined {
   if (type === "tall-grass") return ["Recortado", "Medio", "Alto", "Muy alto · inclinado"];
   if (type === "tomatoes") return ["Brote", "Floración", "Frutos verdes", "Frutos maduros"];
   if (type === "wheat") return ["Ralo", "Espigado", "Alto · inclinado", "Cosechado parcialmente"];
   return undefined;
}
