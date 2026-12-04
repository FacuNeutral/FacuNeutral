export const PORTFOLIO_SECTIONS = [
   { id: "simulation", title: "Demostración de uso", description: "Una demo guiada por los casos de uso principales y la respuesta del sistema en cada uno.", keywords: "3D simulador granja sensores suministros clima aire detección demostración recorrido" },
   { id: "business", title: "Propuesta de negocio", description: "El punto de partida, el problema que buscaba resolver y la solución que propuse.", keywords: "origen problema solución idea emprendimiento recursos avicultura" },
   { id: "architecture", title: "Arquitectura del sistema", description: "Cómo se conectan la app, el servidor, los microservicios de ML y Firebase, y cómo fluye una solicitud.", keywords: "api backend frontend aprendizaje automático machine learning base de datos infraestructura" },
] as const;

export type PortfolioSectionId = (typeof PORTFOLIO_SECTIONS)[number]["id"];
export type PortfolioSection = { id: PortfolioSectionId; title: string; description: string; keywords: string };
export const SIMULATION = PORTFOLIO_SECTIONS[0];

export const PROJECT_FOCUS_LABELS = {
   realExperience: "Experiencia laboral",
   technical: "Demostración técnica",
   integratedSolution: "Solución integral",
   productDesign: "Diseño de producto",
   design3D: "Diseño 3D",
} as const;

export type ProjectFocus = keyof typeof PROJECT_FOCUS_LABELS;

export const POULTRY_PROJECT = {
   id: "poultry-track",
   title: "Poultry Track",
   logo: `${import.meta.env.BASE_URL}favicon.png`,
   description: "Monitoreo y control de una granja avícola conectada.",
   keywords: "poulty polytrack avicultura gallinero IoT sensores",
   focus: ["realExperience", "technical", "design3D"],
   sections: PORTFOLIO_SECTIONS,
} satisfies PortfolioProject & { logo: string };

const sampleProjects = [
   {
      id: "red-de-agua",
      title: "Red de Agua",
      description: "Gestión de fugas en una red de agua, desde la detección hasta la reparación.",
      keywords: "app agua infraestructura sensores cuadrillas mantenimiento",
      focus: ["integratedSolution"],
      landscapeId: "riego-vivo",
      sectionTitles: { business: "Gestión de fugas", architecture: "Sensores y órdenes de trabajo", simulation: "De la alerta a la reparación" },
      sectionDescriptions: {
         business: "El equipo operativo prioriza las fugas según el caudal perdido y el área afectada.",
         architecture: "Las lecturas de presión y caudal alimentan un mapa que vincula cada alerta con una orden de trabajo.",
         simulation: "Una caída de presión genera una alerta. La cuadrilla registra la reparación y el equipo verifica que el caudal volvió a su nivel habitual.",
      },
   },
   {
      id: "brujula-urbana", title: "Brújula Urbana", description: "Mapas de accesibilidad y recorridos a pie por la ciudad.", keywords: "app mapas movilidad turismo",
      focus: ["productDesign"],
      sectionTitles: { business: "Propuesta de movilidad", architecture: "Cómo se construye el mapa", simulation: "Recorrido accesible" },
      sectionDescriptions: { business: "Ayuda a planificar caminatas según la pendiente, el estado de las veredas y la presencia de rampas.", architecture: "Combina datos abiertos de la ciudad con reportes vecinales geolocalizados.", simulation: "Al buscar una biblioteca, la aplicación compara el camino más corto con uno que evita escaleras." },
   },
   {
      id: "mercado-circular", title: "Mercado Circular", description: "Catálogo de intercambio y reparación de objetos usados.", keywords: "app comercio catálogo comunidad",
      focus: ["productDesign"],
      sectionTitles: { business: "Propuesta de negocio", architecture: "Arquitectura del catálogo", simulation: "Flujo de intercambio" },
      sectionDescriptions: { business: "Conecta a vecinos que quieren reutilizar objetos con personas que pueden repararlos.", architecture: "El catálogo filtra publicaciones por categoría, estado y distancia.", simulation: "Una vecina publica una lámpara rota y coordina su entrega con un taller del barrio." },
   },
   {
      id: "bitacora-solar", title: "Bitácora Solar", description: "Monitoreo de energía y alertas para instalaciones solares.", keywords: "app IoT sensores datos tablero",
      focus: ["technical"],
      sectionTitles: { business: "Caso de monitoreo energético", architecture: "Arquitectura del sistema", simulation: "Demostración de alertas" },
      sectionDescriptions: { business: "Facilita el seguimiento diario de pequeñas instalaciones fotovoltaicas.", architecture: "Un receptor guarda las lecturas del inversor y calcula tendencias de generación.", simulation: "El tablero muestra una caída de producción y permite revisar a qué hora empezó." },
   },
   {
      id: "riego-vivo", title: "Riego Vivo", description: "Planificación de riego según humedad del suelo y clima.", keywords: "app IoT sensores agricultura",
      focus: ["technical"],
      sectionTitles: { business: "Propuesta de ahorro de agua", architecture: "Red de sensores", simulation: "Programación del riego" },
      sectionDescriptions: { business: "Ayuda a pequeños productores a regar según el estado del suelo y el pronóstico.", architecture: "Las sondas de cada sector envían lecturas de humedad a una estación central.", simulation: "Al pronosticarse lluvia, el planificador propone posponer el riego de la tarde." },
   },
   {
      id: "archivo-sonoro", title: "Archivo Sonoro", description: "Colección de paisajes sonoros con etiquetado automático.", keywords: "app audio IA ML catálogo",
      focus: ["technical"],
      sectionTitles: { business: "Origen del archivo", architecture: "Procesamiento de audio", simulation: "Exploración del archivo" },
      sectionDescriptions: { business: "Preserva grabaciones de espacios públicos que cambian con el tiempo.", architecture: "El sistema propone etiquetas a partir del audio y guarda la ubicación y fecha de cada grabación.", simulation: "Una consulta por «lluvia» reúne grabaciones de distintas plazas y permite escucharlas en orden cronológico." },
   },
   {
      id: "turno-claro", title: "Turno Claro", description: "Gestión de turnos y recordatorios para espacios compartidos.", keywords: "app calendario agenda reservas",
      focus: ["productDesign"],
      sectionTitles: { business: "Propuesta de servicio", architecture: "Integración con calendarios", simulation: "Demostración de uso" },
      sectionDescriptions: { business: "Permite reservar salas y equipos desde un calendario común.", architecture: "El servicio valida la disponibilidad antes de confirmar y sincronizar una reserva.", simulation: "Una persona cancela su turno y el horario vuelve a quedar disponible para el equipo." },
   },
] satisfies (Omit<PortfolioProject, "sections"> & {
   sectionTitles: Record<PortfolioSectionId, string>;
   sectionDescriptions: Record<PortfolioSectionId, string>;
})[];

type SearchText = {
   title: string;
   description: string;
   keywords: string;
};

export type PortfolioProject = SearchText & {
   id: string;
   focus: readonly ProjectFocus[];
   landscapeId?: string;
   sample?: boolean;
   sections: readonly PortfolioSection[];
};

type SearchResult = { project: PortfolioProject; sections: readonly PortfolioSection[]; preferSection: boolean };
export type SearchPopularity = Partial<Record<PortfolioSectionId, number>>;
export const PORTFOLIO_TITLE = "Portafolio";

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

export const SAMPLE_PROJECTS = sampleProjects.map(({ sectionTitles, sectionDescriptions, ...project }) => ({
   ...project,
   sample: true,
   sections: PORTFOLIO_SECTIONS.map(({ id, title }) => ({
      id,
      title: sectionTitles[id],
      keywords: title,
      description: sectionDescriptions[id],
   })),
}));
export function resolvePortfolioView(params: URLSearchParams) {
   const destination = params.get("portfolio");
   const [projectId, sampleSectionId] = (destination ?? "").split("/", 2);
   const sample = SAMPLE_PROJECTS.find(project => project.id === projectId);
   const opensCanvas = destination === null && (
      import.meta.env.VITE_PRODUCTION?.toLowerCase() === "true" ||
      params.has("canvasSection") || params.has("labModel") || params.has("portraitLab") ||
      params.has("renderMode") || params.has("effectsMode")
   );
   const section = sample
      ? sample.sections.find(entry => entry.id === sampleSectionId)
      : PORTFOLIO_SECTIONS.find(entry => entry.id === destination) ?? (opensCanvas ? SIMULATION : undefined);
   const project = sample ?? (destination === POULTRY_PROJECT.id || section ? POULTRY_PROJECT : undefined);
   return { project, section, isSimulation: !sample && section?.id === SIMULATION.id };
}

export function portfolioHref(params: URLSearchParams, projectId?: string, sectionId?: PortfolioSectionId) {
   const next = new URLSearchParams(params);
   const destination = !projectId ? "overview" : !sectionId ? projectId :
      projectId === POULTRY_PROJECT.id ? sectionId : `${projectId}/${sectionId}`;
   next.set("portfolio", destination);
   next.delete("canvasSection");
   next.delete("labModel");
   next.delete("portraitLab");
   return `?${next}`;
}

export const PORTFOLIO_PROJECTS: readonly PortfolioProject[] = [POULTRY_PROJECT, ...SAMPLE_PROJECTS];
const searchIndex = PORTFOLIO_PROJECTS.map(project => ({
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

export function searchPortfolio(query: string, popularity: SearchPopularity, focus?: ProjectFocus): {
   includesOverview: boolean;
   projects: SearchResult[];
} {
   const phrase = normalize(query);
   const includesOverview = normalize(PORTFOLIO_TITLE).startsWith(phrase) || "portfolio".startsWith(phrase);
   const matchingProjects = focus ? searchIndex.filter(({ project }) => project.focus.includes(focus)) : searchIndex;
   if (!phrase) return {
      includesOverview,
      projects: matchingProjects.map(({ project }) => ({
         project,
         sections: project.sample ? project.sections :
            [...project.sections].sort((a, b) => (popularity[b.id] ?? 0) - (popularity[a.id] ?? 0)),
         preferSection: false,
      })),
   };

   const exactSections = matchingProjects.flatMap(({ project, sections }) => {
      const matches = sections.filter(({ text }) => text.title === phrase).map(({ section }) => section);
      return matches.length ? [{ project, sections: matches, preferSection: true }] : [];
   });
   if (exactSections.length) return { includesOverview, projects: exactSections };

   const terms = [...new Set(phrase.split(" "))];

   const projects = matchingProjects.flatMap(({ project, text, sections }) => {
      const projectWeights = terms.map(term => termWeight(text, term));
      const projectScore = matchScore(text.title, phrase, projectWeights);
      const matchesProjectTitle = projectWeights.every(weight => weight >= 8);
      const sectionMatches = sections.flatMap(({ section, text }) => {
         const sectionWeights = terms.map(term => termWeight(text, term));
         const weights = projectScore > 0 ? sectionWeights :
            sectionWeights.map((weight, index) => Math.max(projectWeights[index], weight));
         const score = matchScore(text.title, phrase, weights);
         return score > 0 ? [{ section, score }] : [];
      });
      const score = Math.max(projectScore, ...sectionMatches.map(match => match.score));
      if (score === 0) return [];
      const visibleSections = matchesProjectTitle ? project.sections : sectionMatches
         .sort((a, b) => b.score - a.score).map(match => match.section);
      return [{ project, sections: visibleSections, preferSection: !matchesProjectTitle && visibleSections.length > 0, score }];
   }).sort((a, b) => b.score - a.score).map(({ project, sections, preferSection }) => ({ project, sections, preferSection }));

   return { includesOverview, projects };
}
