export const PORTFOLIO_SECTIONS = [
   { id: "business", title: "Propuesta de negocio", description: "El punto de partida, el problema que buscaba resolver y la solución que propuse.", keywords: "origen problema solución idea emprendimiento recursos avicultura" },
   { id: "architecture", title: "Arquitectura del sistema", description: "Cómo se conectan la app, el servidor, los microservicios de ML y Firebase, y cómo fluye una solicitud.", keywords: "api backend frontend aprendizaje automático machine learning base de datos infraestructura" },
   { id: "simulation", title: "Demostración de uso", description: "Una demo guiada por los casos de uso principales y la respuesta del sistema en cada uno.", keywords: "3D simulador granja sensores suministros clima aire detección demostración recorrido" },
] as const;

export type PortfolioSectionId = (typeof PORTFOLIO_SECTIONS)[number]["id"];
export type PortfolioSection = { id: PortfolioSectionId; title: string; description: string; keywords: string };
export const SIMULATION = PORTFOLIO_SECTIONS[2];

export const POULTRY_PROJECT = {
   id: "poultry-track",
   title: "Poultry Track",
   logo: `${import.meta.env.BASE_URL}favicon.png`,
   description: "Monitoreo y control de una granja avícola conectada.",
   keywords: "poulty polytrack avicultura gallinero IoT sensores",
   sections: PORTFOLIO_SECTIONS,
};

const sampleProjects = [
   {
      title: "Brújula Urbana", description: "Mapas de accesibilidad y recorridos a pie por la ciudad.", mark: "BU", keywords: "app mapas movilidad turismo",
      sectionTitles: { business: "Propuesta de movilidad", architecture: "Cómo se construye el mapa", simulation: "Recorrido accesible" },
   },
   {
      title: "Mercado Circular", description: "Catálogo de intercambio y reparación de objetos usados.", mark: "MC", keywords: "app comercio catálogo comunidad",
      sectionTitles: { business: "Propuesta de negocio", architecture: "Arquitectura del catálogo", simulation: "Flujo de intercambio" },
   },
   {
      title: "Bitácora Solar", description: "Monitoreo de energía y alertas para instalaciones solares.", mark: "BS", keywords: "app IoT sensores datos tablero",
      sectionTitles: { business: "Caso de monitoreo energético", architecture: "Arquitectura del sistema", simulation: "Demostración de alertas" },
   },
   {
      title: "Riego Vivo", description: "Planificación de riego según humedad del suelo y clima.", mark: "RV", keywords: "app IoT sensores agricultura",
      sectionTitles: { business: "Propuesta de ahorro de agua", architecture: "Red de sensores", simulation: "Programación del riego" },
   },
   {
      title: "Archivo Sonoro", description: "Colección de paisajes sonoros con etiquetado automático.", mark: "AS", keywords: "app audio IA ML catálogo",
      sectionTitles: { business: "Origen del archivo", architecture: "Procesamiento de audio", simulation: "Exploración del archivo" },
   },
   {
      title: "Turno Claro", description: "Gestión de turnos y recordatorios para espacios compartidos.", mark: "TC", keywords: "app calendario agenda reservas",
      sectionTitles: { business: "Propuesta de servicio", architecture: "Integración con calendarios", simulation: "Demostración de uso" },
   },
];

type SearchText = {
   title: string;
   description: string;
   keywords: string;
};

type PortfolioProject = SearchText & {
   id: string;
   logo?: string;
   mark?: string;
   sample?: boolean;
   sections: readonly PortfolioSection[];
};

type SearchResult = { project: PortfolioProject; sections: readonly PortfolioSection[] };
export type SearchPopularity = Partial<Record<PortfolioSectionId, number>>;

const normalize = (text: string) => text.toLowerCase().normalize("NFD")
   .replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, " ").trim();

function indexText(entry: SearchText) {
   const title = normalize(entry.title);
   return {
      title,
      titleWords: title.split(" "),
      keywords: normalize(entry.keywords).split(" "),
      description: normalize(entry.description).split(" "),
   };
}

const projects: PortfolioProject[] = [
   POULTRY_PROJECT,
   ...sampleProjects.map(({ sectionTitles, ...project }) => ({
      ...project,
      id: project.mark,
      sample: true,
      sections: PORTFOLIO_SECTIONS.map(({ id, title }) => ({
         id,
         title: sectionTitles[id],
         keywords: title,
         description: "",
      })),
   })),
];
const searchIndex = projects.map(project => ({
   project,
   text: indexText(project),
   sections: project.sections.map(section => ({ section, text: indexText(section) })),
}));

function termWeight(text: ReturnType<typeof indexText>, term: string) {
   if (text.titleWords.includes(term)) return 12;
   if (text.titleWords.some(word => word.startsWith(term))) return 8;
   if (text.keywords.some(word => word.startsWith(term))) return 4;
   return text.description.some(word => word.startsWith(term)) ? 2 : 0;
}

function matchScore(title: string, phrase: string, weights: number[]) {
   if (weights.includes(0)) return 0;
   const phraseBonus = title === phrase ? 32 : title.startsWith(phrase) ? 16 : title.includes(phrase) ? 8 : 0;
   return weights.reduce((sum, weight) => sum + weight, phraseBonus);
}

export function searchPortfolio(query: string, popularity: SearchPopularity): SearchResult[] {
   const phrase = normalize(query);
   if (!phrase) return projects.map(project => ({
      project,
      sections: project.sample ? project.sections :
         [...project.sections].sort((a, b) => (popularity[b.id] ?? 0) - (popularity[a.id] ?? 0)),
   }));
   const terms = [...new Set(phrase.split(" "))];

   return searchIndex.flatMap(({ project, text, sections }) => {
      const projectWeights = terms.map(term => termWeight(text, term));
      const projectScore = matchScore(text.title, phrase, projectWeights);
      const sectionMatches = sections.flatMap(({ section, text }) => {
         const weights = terms.map((term, index) => Math.max(projectWeights[index], termWeight(text, term)));
         const score = matchScore(text.title, phrase, weights);
         return score > 0 ? [{ section, score }] : [];
      });
      const score = Math.max(projectScore, ...sectionMatches.map(match => match.score));
      if (score === 0) return [];
      const visibleSections = projectScore > 0 ? project.sections : sectionMatches
         .sort((a, b) => b.score - a.score).map(match => match.section);
      return [{ project, sections: visibleSections, score }];
   }).sort((a, b) => b.score - a.score).map(({ project, sections }) => ({ project, sections }));
}
