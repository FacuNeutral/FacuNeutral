export const SIMULATION = { id: "simulation", title: "Demostración de uso", description: "Una demo guiada por los casos de uso principales y la respuesta del sistema en cada uno.", keywords: "3D simulador granja sensores suministros clima aire detección demostración recorrido" } as const;
export const PORTFOLIO_SECTIONS = [
   { id: "business", title: "Propuesta de negocio", description: "El punto de partida, el problema que buscaba resolver y la solución que propuse.", keywords: "origen problema solución idea emprendimiento recursos avicultura" },
   { id: "architecture", title: "Arquitectura del sistema", description: "Cómo se conectan la app, el servidor, los microservicios de ML y Firebase, y cómo fluye una solicitud.", keywords: "api backend frontend aprendizaje automático machine learning base de datos infraestructura" },
   SIMULATION,
] as const;

export type PortfolioSectionId = (typeof PORTFOLIO_SECTIONS)[number]["id"];
export type PortfolioSection = { id: PortfolioSectionId; title: string; description: string; keywords: string };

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
   summary: "Poultry Track reúne las lecturas de los sensores y las alertas de la granja en una app. El simulador muestra cómo revisar las reservas de agua y alimento, seguir los cambios del ambiente y decidir cuándo intervenir.",
   keywords: "poulty polytrack avicultura gallinero IoT sensores",
   focus: ["realExperience", "technical", "design3D"],
   sections: PORTFOLIO_SECTIONS,
} satisfies PortfolioProject & { logo: string };

const sampleProjects = [
   {
      id: "red-de-agua",
      title: "Red de Agua",
      description: "Gestión de fugas en una red de agua, desde la detección hasta la reparación.",
      summary: "Un mapa ayuda al equipo de mantenimiento a localizar caídas de presión, asignar reparaciones a las cuadrillas y comprobar con nuevas lecturas que se recuperó el caudal.",
      keywords: "app agua infraestructura sensores cuadrillas mantenimiento",
      focus: ["integratedSolution"],
      landscapeId: "riego-vivo",
      demoSteps: ["El sensor registra una caída de presión y el mapa señala el tramo afectado.", "El equipo abre una orden y la cuadrilla registra la reparación en ese tramo.", "Las nuevas lecturas confirman que el caudal volvió a su nivel habitual."],
      sectionTitles: { business: "Gestión de fugas", architecture: "Sensores y órdenes de trabajo", simulation: "De la alerta a la reparación" },
      sectionDescriptions: {
         business: "El equipo operativo prioriza las fugas según el caudal perdido y el área afectada.",
         architecture: "Las lecturas de presión y caudal alimentan un mapa que vincula cada alerta con una orden de trabajo.",
         simulation: "Una caída de presión genera una alerta. La cuadrilla registra la reparación y el equipo verifica que el caudal volvió a su nivel habitual.",
      },
   },
   {
      id: "brujula-urbana", title: "Brújula Urbana", description: "Mapas de accesibilidad y recorridos a pie por la ciudad.", keywords: "app mapas movilidad turismo",
      summary: "El mapa muestra pendientes, rampas y obstáculos de cada trayecto para que las personas puedan elegir cómo llegar antes de salir.",
      focus: ["productDesign"],
      demoSteps: ["Una persona busca la biblioteca en el mapa.", "El trayecto más corto incluye una escalera. El mapa ofrece un recorrido alternativo por una rampa.", "La persona selecciona el recorrido accesible y consulta las indicaciones."],
      sectionTitles: { business: "Propuesta de movilidad", architecture: "Cómo se construye el mapa", simulation: "Recorrido accesible" },
      sectionDescriptions: { business: "Ayuda a planificar caminatas según la pendiente, el estado de las veredas y la presencia de rampas.", architecture: "Combina datos abiertos de la ciudad con reportes vecinales geolocalizados.", simulation: "Al buscar una biblioteca, la aplicación compara el camino más corto con uno que evita escaleras." },
   },
   {
      id: "mercado-circular", title: "Mercado Circular", description: "Catálogo de intercambio y reparación de objetos usados.", keywords: "app comercio catálogo comunidad",
      summary: "Vecinos y talleres del barrio pueden publicar objetos, encontrar quién los repare y coordinar su entrega dentro de una misma comunidad.",
      focus: ["productDesign"],
      demoSteps: ["Una vecina publica una lámpara rota en el catálogo.", "Un taller cercano encuentra la publicación y se ofrece a revisarla.", "La vecina y el taller coordinan la entrega de la lámpara."],
      sectionTitles: { business: "Propuesta de negocio", architecture: "Arquitectura del catálogo", simulation: "Flujo de intercambio" },
      sectionDescriptions: { business: "Conecta a vecinos que quieren reutilizar objetos con personas que pueden repararlos.", architecture: "El catálogo filtra publicaciones por categoría, estado y distancia.", simulation: "Una vecina publica una lámpara rota y coordina su entrega con un taller del barrio." },
   },
   {
      id: "bitacora-solar", title: "Bitácora Solar", description: "Monitoreo de energía y alertas para instalaciones solares.", keywords: "app IoT sensores datos tablero",
      summary: "El tablero reúne la producción diaria y las lecturas del inversor para que el equipo pueda investigar una caída desde el momento en que aparece.",
      focus: ["technical"],
      demoSteps: ["El tablero avisa cuando las lecturas del inversor muestran una caída de producción.", "La persona a cargo abre el gráfico del día desde la alerta.", "Al consultar la serie de lecturas, identifica la hora en que comenzó la caída."],
      sectionTitles: { business: "Caso de monitoreo energético", architecture: "Arquitectura del sistema", simulation: "Demostración de alertas" },
      sectionDescriptions: { business: "Facilita el seguimiento diario de pequeñas instalaciones fotovoltaicas.", architecture: "Un receptor guarda las lecturas del inversor y calcula tendencias de generación.", simulation: "El tablero muestra una caída de producción y permite revisar a qué hora empezó." },
   },
   {
      id: "riego-vivo", title: "Riego Vivo", description: "Planificación de riego según humedad del suelo y clima.", keywords: "app IoT sensores agricultura",
      summary: "Un calendario permite ajustar el riego de cada sector con las mediciones de humedad y el pronóstico, y revisar el cambio antes de aplicarlo.",
      focus: ["technical"],
      demoSteps: ["El calendario muestra un riego programado para la tarde.", "El planificador revisa la humedad del suelo y detecta lluvia en el pronóstico.", "La persona encargada acepta la sugerencia de posponer el riego y ve el cambio en el calendario."],
      sectionTitles: { business: "Propuesta de ahorro de agua", architecture: "Red de sensores", simulation: "Programación del riego" },
      sectionDescriptions: { business: "Ayuda a pequeños productores a regar según el estado del suelo y el pronóstico.", architecture: "Las sondas de cada sector envían lecturas de humedad a una estación central.", simulation: "Al pronosticarse lluvia, el planificador propone posponer el riego de la tarde." },
   },
   {
      id: "archivo-sonoro", title: "Archivo Sonoro", description: "Colección de paisajes sonoros con etiquetado automático.", keywords: "app audio IA ML catálogo",
      summary: "La colección permite explorar sonidos de plazas y otros espacios públicos por fecha, ubicación y etiquetas como «lluvia».",
      focus: ["technical"],
      demoSteps: ["Una persona busca «lluvia» en el archivo.", "El catálogo reúne las grabaciones con esa etiqueta y muestra la plaza y la fecha de cada una.", "La persona ordena los resultados por fecha y elige una grabación."],
      sectionTitles: { business: "Origen del archivo", architecture: "Procesamiento de audio", simulation: "Exploración del archivo" },
      sectionDescriptions: { business: "Preserva grabaciones de espacios públicos que cambian con el tiempo.", architecture: "El sistema propone etiquetas a partir del audio y guarda la ubicación y fecha de cada grabación.", simulation: "Una consulta por «lluvia» reúne grabaciones de distintas plazas y permite escucharlas en orden cronológico." },
   },
   {
      id: "turno-claro", title: "Turno Claro", description: "Gestión de turnos y recordatorios para espacios compartidos.", keywords: "app calendario agenda reservas",
      summary: "Un calendario compartido muestra cuándo se puede reservar una sala o un equipo y libera el horario cuando alguien cancela su turno.",
      focus: ["productDesign"],
      demoSteps: ["Una persona abre la reserva de una sala en el calendario común.", "Al cancelar el turno, el servicio sincroniza la disponibilidad de la sala.", "El horario aparece libre y otra persona del equipo puede reservarlo."],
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
   summary: string;
   focus: readonly ProjectFocus[];
   landscapeId?: string;
   sample?: boolean;
   demoSteps?: readonly string[];
   sections: readonly PortfolioSection[];
};

type SearchResult = { project: PortfolioProject; sections: readonly PortfolioSection[]; preferSection: boolean };
export type SearchPopularity = Partial<Record<PortfolioSectionId, number>>;
export const PORTFOLIO_TITLE = "Portafolio";
export const PORTFOLIO_OVERVIEW_SECTIONS = [
   { id: "portada", label: "Portada" },
   { id: "experiencia", label: "Experiencia" },
   { id: "sobre-mi", label: "Sobre mí" },
   { id: "proyectos", label: "Proyectos" },
] as const;
export type PortfolioOverviewSectionId = (typeof PORTFOLIO_OVERVIEW_SECTIONS)[number]["id"];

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
export function resolvePortfolioView(params: URLSearchParams, hash = "") {
   const destination = params.get("portfolio");
   const [projectId, routeSection] = (destination ?? "").split("/", 2);
   const selectedProject = PORTFOLIO_PROJECTS.find(project => project.id === projectId);
   const opensCanvas = destination === null && (
      import.meta.env.VITE_PRODUCTION?.toLowerCase() === "true" ||
      params.has("canvasSection") || params.has("labModel") || params.has("portraitLab") ||
      params.has("renderMode") || params.has("effectsMode")
   );
   const legacySection = PORTFOLIO_SECTIONS.find(entry => entry.id === destination);
   const project: PortfolioProject | undefined = selectedProject ?? (legacySection || opensCanvas ? POULTRY_PROJECT : undefined);
   const demo = opensCanvas || legacySection?.id === SIMULATION.id || routeSection === SIMULATION.id;
   const sectionId = demo ? SIMULATION.id : hash.slice(1) || routeSection || legacySection?.id;
   const section = project?.sections.find(entry => entry.id === sectionId);
   return { project, section, isSimulation: demo && Boolean(project) };
}

export function portfolioHref(params: URLSearchParams, destination = "overview", sectionId?: PortfolioSectionId) {
   const next = new URLSearchParams(params);
   const isDemo = sectionId === SIMULATION.id;
   next.set("portfolio", isDemo ? `${destination}/${sectionId}` : destination);
   next.delete("canvasSection");
   next.delete("labModel");
   next.delete("portraitLab");
   return `?${next}${sectionId && !isDemo ? `#${sectionId}` : ""}`;
}

export function portfolioDemoHref(params: URLSearchParams, projectId: string) {
   return portfolioHref(params, projectId, SIMULATION.id);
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
