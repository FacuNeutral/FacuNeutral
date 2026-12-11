import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ArrowDown, ArrowRight, Play } from "lucide-react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import farmPreview from "@/assets/images/app-preview-farm.png";
import PortfolioLandscape from "@/components/PortfolioLandscape";
import { POULTRY_PROJECT, PORTFOLIO_OVERVIEW_SECTIONS, PORTFOLIO_PROJECTS, SIMULATION, portfolioDemoHref, portfolioHref, type PortfolioOverviewSectionId, type PortfolioProject, type PortfolioSectionId } from "../data/portfolioProjects";

const covers = import.meta.glob<string>("../../../assets/images/portfolio-covers/*.webp", {
   eager: true,
   import: "default",
   query: "?url",
});

function coverFor(id: string) {
   return covers[`../../../assets/images/portfolio-covers/${id}.webp`];
}

function usePortfolioScroll<Section extends string>(
   scrollport: RefObject<HTMLElement | null>,
   target: Section,
   onSectionChange: (section: Section) => void,
   focusTarget = false,
) {
   const { key: locationKey, state } = useLocation();
   const navigationType = useNavigationType();
   const initialLocation = useRef<string | null>(locationKey);
   const stepDirection = state?.portfolioStepDirection === -1 ? -1 : 1;

   useLayoutEffect(() => {
      const container = scrollport.current;
      if (!container) return;
      const firstVisit = initialLocation.current === locationKey;
      if (!firstVisit) initialLocation.current = null;
      const chapters = Array.from(container.querySelectorAll<HTMLElement>("[data-portfolio-section]")).reverse();
      const requested = chapters.find(chapter => chapter.id === target);
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      const clearance = () => parseFloat(getComputedStyle(container).scrollPaddingTop) || 0;
      const clamp = (top: number) => Math.max(0, Math.min(top, container.scrollHeight - container.clientHeight));
      const scrollTo = (top: number) => container.scrollTo({ top, behavior: "instant" });
      const targetTop = () => requested ? clamp(container.scrollTop + requested.getBoundingClientRect().top
         - container.getBoundingClientRect().top - clearance()) : 0;
      let frame = 0;
      let navigating = false;
      let wheelDestination: number | undefined;
      let entrance: Animation | undefined;

      const updateSection = () => {
         if (navigating) return;
         const line = container.getBoundingClientRect().top + clearance() + 2;
         const active = chapters.find(chapter => chapter.getBoundingClientRect().top <= line) ?? chapters[chapters.length - 1];
         if (active) onSectionChange(active.id as Section);
      };
      const stop = () => {
         cancelAnimationFrame(frame);
         frame = 0;
         navigating = false;
         wheelDestination = undefined;
         entrance?.cancel();
      };
      const animateTo = (destination: number, duration: number) => {
         cancelAnimationFrame(frame);
         const from = container.scrollTop;
         const started = performance.now();
         const draw = (now: number) => {
            const progress = Math.min(1, Math.max(0, (now - started) / duration));
            scrollTo(from + (destination - from) * (1 - (1 - progress) ** 3));
            if (progress < 1) {
               frame = requestAnimationFrame(draw);
            } else {
               if (navigating) scrollTo(targetTop());
               stop();
               updateSection();
            }
         };
         frame = requestAnimationFrame(draw);
      };
      const onWheel = (event: WheelEvent) => {
         if (event.defaultPrevented || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
         if (navigating || entrance?.playState === "running") {
            stop();
            updateSection();
         }
         // Touchpads and touch input keep their native momentum.
         const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE;
         const detent = Math.abs(event.deltaY);
         const discrete = lines || (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && (detent === 100 || detent === 120));
         if (motion.matches || !discrete || !event.cancelable) {
            if (wheelDestination !== undefined) stop();
            return;
         }
         event.preventDefault();
         const delta = event.deltaY * (lines ? 32 : 1);
         const current = container.scrollTop;
         const pending = wheelDestination ?? current;
         const base = Math.sign(pending - current) === Math.sign(delta) ? pending : current;
         wheelDestination = clamp(base + delta);
         animateTo(wheelDestination, 140);
      };
      const interrupt = () => {
         if (!frame && entrance?.playState !== "running") return;
         stop();
         updateSection();
      };
      const onKeyDown = (event: KeyboardEvent) => {
         if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) interrupt();
      };

      const destination = targetTop();
      if (focusTarget) requested?.focus({ preventScroll: true });
      if (motion.matches || (firstVisit && navigationType === "POP")) {
         scrollTo(destination);
      } else {
         if (firstVisit) {
            const travel = Math.min(160, container.clientHeight * .22);
            scrollTo(clamp(destination - stepDirection * travel));
            if (Math.abs(destination - container.scrollTop) <= 1) {
               // At a scroll boundary, move the incoming page in the travel direction.
               entrance = container.animate([
                  { opacity: .8, translate: `0 ${stepDirection * 24}px` },
                  { opacity: 1, translate: "0 0" },
               ], { duration: 220, easing: "cubic-bezier(.22,.76,.24,1)" });
            }
         }
         if (Math.abs(destination - container.scrollTop) > 1) {
            // Keep the dock pointed at the selected chapter while passing intermediate headings.
            navigating = true;
            onSectionChange(target);
            animateTo(destination, 240);
         }
      }
      updateSection();
      container.addEventListener("scroll", updateSection, { passive: true });
      container.addEventListener("wheel", onWheel, { passive: false });
      container.addEventListener("pointerdown", interrupt, { passive: true });
      container.addEventListener("keydown", onKeyDown);
      const resize = new ResizeObserver(updateSection);
      resize.observe(container);
      chapters.forEach(chapter => resize.observe(chapter));
      return () => {
         stop();
         resize.disconnect();
         container.removeEventListener("scroll", updateSection);
         container.removeEventListener("wheel", onWheel);
         container.removeEventListener("pointerdown", interrupt);
         container.removeEventListener("keydown", onKeyDown);
      };
   }, [focusTarget, locationKey, navigationType, onSectionChange, scrollport, stepDirection, target]);
}

const experience = [
   {
      title: "Experiencias laborales",
      phase: "Del problema a la propuesta",
      name: "Definir qué necesita saber quien cuida la granja",
      description: "En Poultry Track, las revisiones de agua, alimento y ambiente dieron lugar a una propuesta de monitoreo con alertas para decidir cuándo intervenir.",
      section: "business",
   },
   {
      title: "Experiencias de diseño",
      phase: "De la propuesta a la interfaz",
      name: "Diseñar el recorrido de una alerta",
      description: "El diseño organiza el camino desde el aviso inicial hasta la lectura del sensor y la decisión que debe tomar la persona a cargo.",
      section: "architecture",
   },
   {
      title: "Demostraciones técnicas",
      phase: "De la interfaz a la simulación",
      name: "Poner a prueba el flujo en una granja 3D",
      description: "El simulador permite recorrer casos de clima, detección y suministros y comparar qué información hace falta para actuar en cada uno.",
      section: "simulation",
   },
] as const satisfies readonly { title: string; phase: string; name: string; description: string; section: PortfolioSectionId }[];

const profile = [
   ["Diseño de producto", "Me interesa reducir los pasos entre detectar un cambio, entender qué pasó y decidir cómo actuar."],
   ["Desarrollo full stack", "Exploro cómo conectar interfaces con datos y servicios, y cómo mostrar el resultado de cada solicitud."],
   ["Prototipado interactivo", "Uso recorridos guiados y entornos 3D para mostrar cómo se comporta una idea en situaciones concretas."],
] as const;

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

function PortfolioGallery({ params, onSectionChange }: {
   params: URLSearchParams;
   onSectionChange: (section: PortfolioOverviewSectionId) => void;
}) {
   const { hash } = useLocation();
   const scrollport = useRef<HTMLDivElement>(null);
   const overviewHref = portfolioHref(params);
   const cover = coverFor("about-facundo");

   const requested = PORTFOLIO_OVERVIEW_SECTIONS.find(({ id }) => `#${id}` === hash);
   usePortfolioScroll(scrollport, requested?.id ?? "portada", onSectionChange, Boolean(requested));

   return <div ref={scrollport} className="portfolio-gallery">
      <section id="portada" data-portfolio-section tabIndex={-1} data-project="about-facundo" className="portfolio-project-hero portfolio-profile-hero" aria-labelledby="portfolio-title">
         {cover && <img className="portfolio-hero-image" src={cover} alt="Retrato ilustrado de Facundo Alvarez sobre figuras verdes y turquesa" fetchPriority="high" />}
         <header className="portfolio-hero-content">
            <h1 id="portfolio-title" className="portfolio-cover-title">Portafolio</h1>
            <p className="portfolio-hero-description">Diseño de producto y desarrollo full stack</p>
            <p className="portfolio-hero-summary">Trabajo con interfaces, servicios y simulaciones interactivas para mostrar cómo funciona un producto en su contexto de uso.</p>
            <Link className="portfolio-gallery-action portfolio-hero-action" to={`${overviewHref}#experiencia`}>
               Recorrer la experiencia <ArrowDown size={18} aria-hidden="true" />
            </Link>
         </header>
      </section>
      <section id="experiencia" data-portfolio-section tabIndex={-1} className="portfolio-gallery-content" aria-labelledby="portfolio-experience-title">
         <h2 id="portfolio-experience-title">Experiencia</h2>
         <p className="portfolio-section-intro">El recorrido de Poultry Track, desde las tareas de la granja hasta la demostración interactiva.</p>
         <ol className="portfolio-timeline">
            {experience.map(({ title, phase, name, description, section }) => <li key={section}>
               <h3>{title}</h3>
               <p className="portfolio-timeline-phase">{phase}</p>
               <h4>{name}</h4>
               <p>{description}</p>
               <Link className="portfolio-text-link" to={`${portfolioHref(params, POULTRY_PROJECT.id)}#${section}`}>
                  {POULTRY_PROJECT.sections.find(entry => entry.id === section)?.title} <ArrowRight size={16} aria-hidden="true" />
               </Link>
            </li>)}
         </ol>
      </section>
      <section id="sobre-mi" data-portfolio-section tabIndex={-1} className="portfolio-gallery-content" aria-labelledby="portfolio-about-title">
         <h2 id="portfolio-about-title">Sobre mí</h2>
         <div className="portfolio-profile-grid">
            {profile.map(([title, description]) => <div key={title}>
               <h3>{title}</h3>
               <p>{description}</p>
            </div>)}
         </div>
      </section>
      <section id="proyectos" data-portfolio-section tabIndex={-1} className="portfolio-gallery-content" aria-labelledby="portfolio-projects-title">
         <h2 id="portfolio-projects-title">Proyectos</h2>
         <Link className="portfolio-featured-project" to={portfolioHref(params, POULTRY_PROJECT.id)}>
            <img src={coverFor(POULTRY_PROJECT.id)} alt="" loading="lazy" />
            <div>
               <h3>{POULTRY_PROJECT.title}</h3>
               <p>{POULTRY_PROJECT.description}</p>
               <span>Explorar proyecto <ArrowRight size={16} aria-hidden="true" /></span>
            </div>
         </Link>
         <h3 id="portfolio-samples-title" className="portfolio-samples-title">Proyectos de muestra</h3>
         <nav className="portfolio-gallery-grid" aria-labelledby="portfolio-samples-title">
            {PORTFOLIO_PROJECTS.filter(project => project.sample).map(project => <Link key={project.id} className="portfolio-gallery-card" to={portfolioHref(params, project.id)}>
               <img src={coverFor(project.id)} alt="" loading="lazy" />
               <div>
                  <h4>{project.title}</h4>
                  <p>{project.description}</p>
               </div>
            </Link>)}
         </nav>
      </section>
   </div>;
}

function PortfolioProjectPage({ project, params, target, onSectionChange }: {
   project: PortfolioProject;
   params: URLSearchParams;
   target?: PortfolioSectionId;
   onSectionChange: (section?: PortfolioSectionId) => void;
}) {
   const scrollport = useRef<HTMLElement>(null);
   const simulation = project.sections.find(entry => entry.id === SIMULATION.id);
   const isPoultry = project.id === POULTRY_PROJECT.id;
   const demoLink = portfolioDemoHref(params, project.id);
   const cover = coverFor(project.id);
   const projectHref = portfolioHref(params, project.id);

   const updateSection = useCallback((id: PortfolioSectionId | "summary") => {
      onSectionChange(id === "summary" ? undefined : id);
   }, [onSectionChange]);
   usePortfolioScroll(scrollport, target ?? "summary", updateSection);

   return <div className="portfolio-index">
      <article ref={scrollport} className="portfolio-index-scroll" aria-label={project.title} tabIndex={0}>
         <section id="summary" data-portfolio-section data-project={project.id} className="portfolio-project-hero" aria-labelledby="summary-title">
            {cover
               ? <img className="portfolio-hero-image" src={cover}
                  alt={isPoultry ? "Una granjera revisa un bebedero junto a las gallinas del corral." : ""} fetchPriority="high" />
               : <PortfolioLandscape id={project.landscapeId ?? project.id} />}
            <div className="portfolio-hero-content">
               {project.sample && <p className="portfolio-hero-kicker">Proyecto de muestra</p>}
               <h1 id="summary-title" className="portfolio-cover-title">{project.title}</h1>
               <p className="portfolio-hero-description">{project.description}</p>
               <p className="portfolio-hero-summary">{project.summary}</p>
               {isPoultry && <Link className="portfolio-gallery-action portfolio-hero-action" to={demoLink}>
                  <Play size={18} aria-hidden="true" /> Ver demostración
               </Link>}
            </div>
         </section>
         <nav className="portfolio-project-contents" aria-labelledby="project-contents-title">
            <h2 id="project-contents-title">Secciones del proyecto</h2>
            <div className="portfolio-profile-grid">
               {project.sections.map(entry => <Link key={entry.id} to={`${projectHref}#${entry.id}`}>
                  <h3>{entry.title} <ArrowRight size={17} aria-hidden="true" /></h3>
                  <p>{entry.description}</p>
               </Link>)}
            </div>
         </nav>
         {project.sections.filter(entry => entry.id !== SIMULATION.id).map(entry => {
            const isBusiness = entry.id === "business";
            const details = isBusiness ? business : architecture;
            return <section key={entry.id} id={entry.id} data-portfolio-section aria-labelledby={`${entry.id}-title`} className="portfolio-chapter">
               <header className="portfolio-article-header">
                  <h2 id={`${entry.id}-title`}>{entry.title}</h2>
                  <p>{entry.description}</p>
               </header>
               {!project.sample && <div className="portfolio-article-body">
                  {details.map(([title, description]) =>
                     <section key={title}><h3>{title}</h3><p>{description}</p></section>
                  )}
                  {!isBusiness && <section>
                     <h3>Flujo de una solicitud</h3>
                     <ol>
                        <li>La app solicita el estado de un recurso o un análisis.</li>
                        <li>El servidor consulta Firebase cuando necesita lecturas guardadas y llama al microservicio de ML cuando la solicitud requiere inferencia.</li>
                        <li>El servidor responde a la app, que muestra el estado o el resultado del análisis.</li>
                     </ol>
                  </section>}
               </div>}
            </section>;
         })}
         {simulation && <section id={SIMULATION.id} data-portfolio-section aria-labelledby="simulation-title" className="portfolio-chapter">
            <div className="portfolio-demo-preview">
               <div className="portfolio-demo-preview-art">
                  {project.sample
                     ? <PortfolioLandscape id={project.landscapeId ?? project.id} />
                     : <img src={farmPreview} alt="Vista de la granja de Poultry Track en el simulador" loading="lazy" />}
               </div>
               <div className="portfolio-demo-preview-copy portfolio-article-header">
                  <h2 id="simulation-title">{simulation.title}</h2>
                  <p>{project.sample ? simulation.description : "Así se ve la granja donde podés recorrer los escenarios de clima, detección y suministros."}</p>
                  <Link className="portfolio-gallery-action portfolio-hero-action" to={demoLink}>
                     <Play size={18} aria-hidden="true" /> {project.sample ? "Iniciar recorrido" : "Ver demostración"}
                  </Link>
               </div>
            </div>
         </section>}
      </article>
   </div>;
}

export function PortfolioSampleDemo({ project }: { project: PortfolioProject }) {
   const simulation = project.sections.find(entry => entry.id === SIMULATION.id);
   const steps = project.demoSteps ?? [];
   const [step, setStep] = useState(0);
   return <article className="portfolio-sample-demo">
      <div className="portfolio-article-cover">
         <PortfolioLandscape id={project.landscapeId ?? project.id} />
      </div>
      <header className="portfolio-article-header">
         <p>{project.title}</p>
         <h1>{simulation?.title}</h1>
         <p>{simulation?.description}</p>
      </header>
      {steps.length > 0 && <div className="portfolio-article-body">
         <section aria-live="polite">
            <h2>Paso {step + 1} de {steps.length}</h2>
            <p>{steps[step]}</p>
         </section>
         <div className="portfolio-demo-controls">
            <button type="button" className="portfolio-gallery-action" disabled={step === 0} onClick={() => setStep(step - 1)}>Anterior</button>
            {step + 1 < steps.length
               ? <button type="button" className="portfolio-gallery-action" onClick={() => setStep(step + 1)}>Siguiente <ArrowRight size={18} aria-hidden="true" /></button>
               : <button type="button" className="portfolio-gallery-action" onClick={() => setStep(0)}>Reiniciar recorrido</button>}
         </div>
      </div>}
   </article>;
}

export default function PortfolioOverview({ target, project, params, onSectionChange, onOverviewSectionChange }: {
   target?: PortfolioSectionId;
   project?: PortfolioProject;
   params: URLSearchParams;
   onSectionChange: (section?: PortfolioSectionId) => void;
   onOverviewSectionChange: (section: PortfolioOverviewSectionId) => void;
}) {
   if (!project) return <PortfolioGallery params={params} onSectionChange={onOverviewSectionChange} />;
   return <PortfolioProjectPage key={project.id} project={project} params={params} target={target} onSectionChange={onSectionChange} />;
}
