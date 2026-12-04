import { ArrowLeft, ArrowUpRight, Boxes, ChartNoAxesCombined, Play } from "lucide-react";
import { Link } from "react-router-dom";
import PortfolioLandscape from "@/components/PortfolioLandscape";
import portfolioLandscapes from "@/assets/images/portfolio-landscapes.svg?no-inline";
import { POULTRY_PROJECT, PORTFOLIO_PROJECTS, SIMULATION, portfolioHref, type PortfolioProject, type PortfolioSection } from "../data/portfolioProjects";

const sectionIcons = { business: ChartNoAxesCombined, architecture: Boxes, simulation: Play };

const business = [
   ["Punto de partida", "El proyecto parte de las tareas de todos los días en un gallinero: revisar las reservas de agua y alimento, observar el ambiente y detectar cambios a tiempo."],
   ["Problema", "Cuando las revisiones dependen de estar en el lugar, una reserva baja o un cambio en la calidad del aire puede pasar desapercibido entre controles."],
   ["Propuesta", "Poultry Track reúne lecturas de sensores y avisos en una app para que quien cuida la granja pueda revisar su estado y decidir cuándo intervenir."],
];

const architecture = [
   ["App", "Consulta el estado de la granja y muestra las lecturas, alertas y resultados."],
   ["Servidor", "Recibe la solicitud de la app y coordina las consultas y el procesamiento que hacen falta."],
   ["Microservicios de ML", "El servidor les deriva las tareas que requieren inferencia, como una predicción o una detección."],
   ["Firebase", "Aporta los datos persistidos que consulta o actualiza el sistema durante el flujo."],
];

function PortfolioGallery({ params }: { params: URLSearchParams }) {
   return <div className="portfolio-gallery">
      <div className="portfolio-gallery-content">
         <header className="portfolio-index-intro">
            <h1>Portafolio</h1>
            <p>Explorá el simulador de Poultry Track y una selección de proyectos de muestra.</p>
         </header>
         <nav className="portfolio-gallery-grid" aria-label="Proyectos">
            {PORTFOLIO_PROJECTS.map(project => <Link key={project.id} className="portfolio-gallery-card" to={portfolioHref(params, project.id)}>
               <span className="portfolio-gallery-art" aria-hidden="true">
                  {project.id === POULTRY_PROJECT.id ? <img src={POULTRY_PROJECT.logo} alt="" /> :
                     <svg viewBox="0 0 32 32" focusable="false"><use href={`${portfolioLandscapes}#${project.landscapeId ?? project.id}`} /></svg>}
               </span>
               <div>
                  <h2>{project.title}</h2>
                  <p>{project.description}</p>
               </div>
            </Link>)}
         </nav>
      </div>
   </div>;
}

function PortfolioIndex({ project, params, onSimulation }: {
   project: PortfolioProject;
   params: URLSearchParams;
   onSimulation: () => void;
}) {
   return <div className="portfolio-index">
      <PortfolioLandscape id={project.landscapeId ?? project.id} />
      <div className="portfolio-index-scroll">
         <article className="portfolio-index-content">
            <header className="portfolio-index-intro">
               {project.sample && <p className="portfolio-index-sample">Proyecto de muestra</p>}
               <h1>{project.title}</h1>
               <p>{project.description}</p>
            </header>
            <nav className="portfolio-index-cards" aria-label={`Secciones de ${project.title}`}>
               {project.sections.map(entry => {
                  const Icon = sectionIcons[entry.id];
                  return <Link key={entry.id} className="portfolio-index-card" to={portfolioHref(params, project.id, entry.id)}
                     onClick={event => {
                        if (project.id === POULTRY_PROJECT.id && entry.id === SIMULATION.id &&
                           !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) onSimulation();
                     }}>
                     <span className="portfolio-index-card-icon"><Icon size={25} aria-hidden="true" /></span>
                     <ArrowUpRight className="portfolio-index-card-arrow" size={20} aria-hidden="true" />
                     <h2>{entry.title}</h2>
                     <p>{entry.description}</p>
                  </Link>;
               })}
            </nav>
         </article>
      </div>
   </div>;
}

export default function PortfolioOverview({ section, project, params, onSimulation }: {
   section?: PortfolioSection;
   project?: PortfolioProject;
   params: URLSearchParams;
   onSimulation: () => void;
}) {
   if (!project) return <PortfolioGallery params={params} />;
   if (!section) return <PortfolioIndex project={project} params={params} onSimulation={onSimulation} />;
   const indexLink = <Link className="portfolio-overview-index-link" to={portfolioHref(params, project.id)}>
      <ArrowLeft size={15} aria-hidden="true" /> Resumen de {project.title}
   </Link>;
   if (project.sample) return <article className="portfolio-overview">
      {indexLink}
      <p className="portfolio-overview-project">Proyecto de muestra</p>
      <h1>{project.title}</h1>
      <p>{project.description}</p>
      <div className="portfolio-overview-details">
         <section><h2>{section.title}</h2><p>{section.description}</p></section>
      </div>
   </article>;
   const isBusiness = section.id === "business";
   const details = isBusiness ? business : architecture;
   return <article className="portfolio-overview">
      {indexLink}
      <p className="portfolio-overview-project"><img src={POULTRY_PROJECT.logo} alt="" />{POULTRY_PROJECT.title}</p>
      <h1>{section.title}</h1>
      <p>{section.description}</p>
      <div className="portfolio-overview-details">{details.map(([title, description]) =>
         <section key={title}><h2>{title}</h2><p>{description}</p></section>
      )}</div>
      {!isBusiness && <section className="portfolio-overview-flow">
         <h2>Flujo de una solicitud</h2>
         <ol>
            <li>La app solicita el estado de un recurso o un análisis.</li>
            <li>El servidor consulta Firebase cuando necesita lecturas guardadas y llama al microservicio de ML cuando la solicitud requiere inferencia.</li>
            <li>El servidor responde a la app, que muestra el estado o el resultado del análisis.</li>
         </ol>
      </section>}
   </article>;
}
