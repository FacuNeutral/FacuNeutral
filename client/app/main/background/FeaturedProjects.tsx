import { ArrowUpRight, PenTool } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { MarketScene, FarmScene } from "./ProjectScenes";
import type { Preferences } from "./useLabPreferences";
import { POULTRY_PROJECT, SAMPLE_PROJECTS, portfolioHref, projectLogo } from "../data/portfolioProjects";

const highlights = [
   {
      project: POULTRY_PROJECT, title: POULTRY_PROJECT.title, category: "Solución destacada", Scene: FarmScene,
      summary: "Gestión de granja avícola mediante un sistema de dispositivos IoT.",
      strengths: [
         "Duración de 8 meses",
         "Conocimiento en múltiples áreas",
         "Comprensión profunda del negocio",
      ],
   },
   {
      project: SAMPLE_PROJECTS.find(project => project.id === "mercado-circular")!, title: "MerCiru", category: "Diseño destacado", Scene: MarketScene,
      summary: "Vecinos y talleres del barrio intercambian y reparan objetos usados.",
      strengths: [
         "Publicación de objetos",
         "Filtros por estado y distancia",
         "Coordinación de entregas",
      ],
   },
] as const;

export default function FeaturedProjects({ cardMode, scenery }: Pick<Preferences, "cardMode" | "scenery">) {
   const [params] = useSearchParams();
   return <div className="bg-highlights">
      {highlights.map(({ project, title, category, summary, strengths, Scene }) =>
         <section className="bg-featured" key={project.id}>
            <h2>
               {project.id === "mercado-circular" && <PenTool aria-hidden="true" strokeWidth={2.5} />}
               {category}
            </h2>
            <Link aria-label={`Ver ${title}`} to={portfolioHref(params, project.id)}>
               <div className="bg-featured-scene" aria-hidden="true">
                  <Scene key={cardMode} mode={cardMode} digitSize={scenery.size} showBinary={scenery.cardBinary} />
               </div>
               <div className="bg-featured-copy">
                  <span className="bg-featured-fill" aria-hidden="true">
                     <canvas width={24} height={32} />
                  </span>
                  <h3>
                     <img src={projectLogo(project)} alt="" />{title}
                     <ArrowUpRight size={19} aria-hidden="true" />
                  </h3>
                  <p>{summary}</p>
                  <ul className="bg-featured-strengths">
                     {strengths.map(item => <li key={item}>{item}</li>)}
                  </ul>
               </div>
            </Link>
         </section>
      )}
   </div>;
}
