import { POULTRY_PROJECT, PORTFOLIO_SECTIONS, SIMULATION } from "@/iagro/project";
import RedDeAgua from "@/red-de-agua/blog";
import BrujulaUrbana from "@/brujula-urbana/blog";
import MercadoCircular from "@/mercado-circular/blog";
import BitacoraSolar from "@/bitacora-solar/blog";
import RiegoVivo from "@/riego-vivo/blog";
import ArchivoSonoro from "@/archivo-sonoro/blog";
import TurnoClaro from "@/turno-claro/blog";

export { POULTRY_PROJECT, PORTFOLIO_SECTIONS, SIMULATION };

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

const sampleProjects = [
   RedDeAgua,
   BrujulaUrbana,
   MercadoCircular,
   BitacoraSolar,
   RiegoVivo,
   ArchivoSonoro,
   TurnoClaro,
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
   slug?: string;
   summary: string;
   focus: readonly ProjectFocus[];
   logo?: string;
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
   { id: "sobre-mi", label: "Potenciales" },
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

export function projectLogo(project: PortfolioProject) {
   return project.logo ?? `${import.meta.env.BASE_URL}brand/${project.landscapeId ?? project.id}.svg`;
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
   const selectedProject = PORTFOLIO_PROJECTS.find(project => project.id === projectId || project.slug === projectId);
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
   const slug = PORTFOLIO_PROJECTS.find(project => project.id === destination)?.slug ?? destination;
   next.set("portfolio", isDemo ? `${slug}/${sectionId}` : slug);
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
