import type { PortfolioProject } from "@/main/data/portfolioProjects";

export const SIMULATION = { id: "simulation", title: "Demostración de uso", description: "Una demo guiada por los casos de uso principales y la respuesta del sistema en cada uno.", keywords: "3D simulador granja sensores suministros clima aire detección demostración recorrido" } as const;
export const PORTFOLIO_SECTIONS = [
   { id: "business", title: "Propuesta de negocio", description: "El punto de partida, el problema que buscaba resolver y la solución que propuse.", keywords: "origen problema solución idea emprendimiento recursos avicultura" },
   { id: "architecture", title: "Arquitectura del sistema", description: "Cómo se conectan la app, el servidor, los microservicios de ML y Firebase, y cómo fluye una solicitud.", keywords: "api backend frontend aprendizaje automático machine learning base de datos infraestructura" },
   SIMULATION,
] as const;

export const POULTRY_PROJECT = {
   id: "poultry-track",
   slug: "iagro",
   title: "Iagro",
   logo: `${import.meta.env.BASE_URL}favicon.png`,
   description: "Monitoreo y control de una granja avícola conectada.",
   summary: "Iagro reúne las lecturas de los sensores y las alertas de la granja en una app. El simulador muestra cómo revisar las reservas de agua y alimento, seguir los cambios del ambiente y decidir cuándo intervenir.",
   keywords: "poultry track poulty polytrack avicultura gallinero IoT sensores",
   focus: ["realExperience", "technical", "design3D"],
   sections: PORTFOLIO_SECTIONS,
} satisfies PortfolioProject;
