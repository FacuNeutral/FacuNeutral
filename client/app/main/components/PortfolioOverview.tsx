import ExperienceJourney from "./ExperienceJourney";
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ArrowRight, Play } from "lucide-react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import PortfolioCover from "../background/BackgroundLab";
import { blockWave } from "../background/blockWave";
import SakuraScene from "../background/SakuraScene";
import { useCoverPreferences } from "../background/useLabPreferences";
import Business from "@/iagro/blog/Business";
import Architecture from "@/iagro/blog/Architecture";
import DemoPreview from "@/iagro/blog/DemoPreview";
import PortfolioLandscape from "@/main/components/PortfolioLandscape";
import { POULTRY_PROJECT, PORTFOLIO_OVERVIEW_SECTIONS, PORTFOLIO_PROJECTS, SIMULATION, portfolioDemoHref, portfolioHref, type PortfolioOverviewSectionId, type PortfolioProject, type PortfolioSectionId } from "../data/portfolioProjects";

const covers = import.meta.glob<string>("../../*/resources/cover.webp", {
   eager: true,
   import: "default",
   query: "?url",
});

function coverFor(id: string) {
   return covers[`../../${id}/resources/cover.webp`];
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
      const desktop = matchMedia("(min-width: 1101px) and (hover: hover) and (pointer: fine)");
      const slots = () => desktop.matches && container.classList.contains("portfolio-gallery");
      const clearance = () => parseFloat(getComputedStyle(container).scrollPaddingTop) || 0;
      const clamp = (top: number) => Math.max(0, Math.min(top, container.scrollHeight - container.clientHeight));
      const scrollTo = (top: number) => container.scrollTo({ top, behavior: "instant" });
      const cover = container.querySelector<HTMLElement>(".portfolio-ascent > #portada");
      const experience = container.querySelector<HTMLElement>(".portfolio-ascent > #experiencia");
      // Measure the layout slots independently of the pinned, dissolving content.
      const chapterTop = (chapter: HTMLElement) => chapter === cover || chapter === experience
         ? chapter.parentElement!.getBoundingClientRect().top + chapter.offsetTop
         : chapter.getBoundingClientRect().top;
      const sectionTop = (chapter: HTMLElement) => clamp(container.scrollTop + chapterTop(chapter)
         - container.getBoundingClientRect().top - (slots() || chapter.id === "experiencia" ? 0 : clearance()));
      const targetTop = () => requested ? sectionTop(requested) : 0;
      let frame = 0;
      let slotTarget: number | undefined;
      let lastWheel = -Infinity;
      let lastAdvance = -Infinity;
      let wheelTravel = 0;
      let speedTimer = 0;
      let pendingStep = 0;
      let direction = 0;
      let navigating = false;
      let wheelDestination: number | undefined;
      let entrance: Animation | undefined;

      const dissolve = (chapter: HTMLElement, shift: number, opacity: number) => {
         chapter.style.translate = shift ? `0 ${shift}px` : "";
         chapter.style.visibility = opacity === 0 ? "hidden" : "";
         const partial = opacity > 0 && opacity < 1;
         if (!partial && !chapter.hasAttribute("data-transitioning")) return;
         chapter.toggleAttribute("data-transitioning", partial);
         if (chapter === cover) {
            chapter.style.setProperty("--portrait-opacity", partial ? String(opacity) : "");
            chapter.style.setProperty("--portrait-blur", partial ? `blur(${(1 - opacity) * 7}px)` : "");
         }
         const selector = chapter === cover
            ? ".bg-name, .bg-intro, .bg-featured, .bg-actions > *"
            : ".career-entry";
         chapter.querySelectorAll<HTMLElement>(selector).forEach(element => {
            if (!partial) {
               element.style.removeProperty("clip-path");
               return;
            }
            const { steps, edge } = blockWave(element);
            // Scroll takes precedence even if the initial reveal is still playing.
            element.style.setProperty("clip-path", edge(Math.floor(opacity * steps)), "important");
         });
      };
      const updateSection = () => {
         if (cover && experience) {
            const height = container.clientHeight;
            const remaining = cover.offsetHeight - container.scrollTop;
            if (remaining > 0 && remaining < height && !motion.matches) {
               const t = 1 - remaining / height;
               dissolve(cover, height - remaining, Math.max(0, 1 - t / .46));
               dissolve(experience, -remaining, Math.max(0, (t - .54) / .46));
            } else {
               dissolve(cover, 0, 1);
               dissolve(experience, 0, 1);
            }
         }
         if (navigating) return;
         const line = container.getBoundingClientRect().top + clearance() + 2;
         const active = chapters.find(chapter => chapterTop(chapter) <= line) ?? chapters[chapters.length - 1];
         if (active) onSectionChange(active.id as Section);
      };
      const stop = () => {
         clearTimeout(pendingStep);
         pendingStep = 0;
         cancelAnimationFrame(frame);
         frame = 0;
         navigating = false;
         wheelDestination = undefined;
         slotTarget = undefined;
         entrance?.cancel();
      };
      const animateTo = (destination: number, duration: number) => {
         cancelAnimationFrame(frame);
         const from = container.scrollTop;
         const started = performance.now();
         const draw = (now: number) => {
            const progress = Math.min(1, Math.max(0, (now - started) / duration));
            const eased = slots() ? progress * progress * (3 - 2 * progress) : 1 - (1 - progress) ** 3;
            scrollTo(from + (destination - from) * eased);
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
      const durationFor = (top: number) => Math.min(top, container.scrollTop) < container.clientHeight - 1 ? 1350 : 700;
      const stopsByChapter = chapters.flatMap(chapter => chapter === experience
         ? Array.from(chapter.querySelectorAll<HTMLElement>(".career-slot"))
         : [chapter]);
      const transitioning = () => slotTarget !== undefined || navigating || entrance?.playState === "running";
      const step = (sign: number) => {
         if (transitioning()) return;
         const current = container.scrollTop;
         const height = container.clientHeight;
         const stops: number[] = [];
         for (const chapter of stopsByChapter) {
            const start = sectionTop(chapter);
            const end = start + Math.max(0, chapter.offsetHeight - height);
            stops.push(start);
            // Preserve access to the entire projects list on short displays.
            for (let top = start; top < end - 1; top += height * .7) {
               stops.push(clamp(Math.min(top + height * .7, end)));
            }
         }
         const next = stops.sort((a, b) => sign * (a - b)).find(top => sign * (top - current) > 1);
         stop();
         if (next === undefined) return;
         const inJourney = experience && Math.min(current, next) >= sectionTop(experience) - 1 &&
            Math.max(current, next) < sectionTop(experience) + experience.offsetHeight - 1;
         if (motion.matches || inJourney) scrollTo(next);
         else {
            slotTarget = next;
            animateTo(next, durationFor(next));
         }
      };
      const onWheel = (event: WheelEvent) => {
         if (event.target instanceof Element && event.target.closest(".bg-tools")) return;
         if (event.defaultPrevented || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
         // Finish the current chapter before accepting input, even on a direction change.
         if (slots() && transitioning()) {
            if (event.cancelable) event.preventDefault();
            return;
         }
         if (slots() && event.cancelable) {
            event.preventDefault();
            const sign = Math.sign(event.deltaY);
            const offset = experience ? container.scrollTop - sectionTop(experience) : -Infinity;
            const last = experience ? experience.offsetHeight - container.clientHeight : 0;
            const inJourney = experience && offset >= -1 && offset <= last + 1;
            const fast = inJourney && experience.dataset.speed === "fast";
            const interval = event.timeStamp - lastWheel;
            const continuing = sign === direction && interval < (inJourney ? 300 : 180);
            const delta = Math.abs(event.deltaY);
            const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? delta * 40
               : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? container.clientHeight : delta;
            lastWheel = event.timeStamp;
            direction = sign;
            if (!continuing) {
               wheelTravel = 0;
               lastAdvance = lastWheel;
               step(sign);
               return;
            }
            if (!inJourney || pixels < 4) return;
            wheelTravel += pixels;
            if (wheelTravel < 80) return;
            const leaving = sign > 0 ? offset >= last - 1 : offset <= 1;
            const delay = (leaving ? 350 : fast ? 55 : 125) - (lastWheel - lastAdvance);
            // Discard extra normal-mode notches instead of advancing after input stops.
            if (delay > 0) {
               if (!fast || leaving) {
                  wheelTravel = 0;
                  return;
               }
               const due = lastWheel + delay;
               if (!pendingStep) pendingStep = window.setTimeout(() => {
                  lastAdvance = due;
                  wheelTravel = 0;
                  step(sign);
               }, Math.max(0, due - performance.now()));
               return;
            }
            lastAdvance = lastWheel;
            wheelTravel = 0;
            if (fast && !leaving) {
               experience.setAttribute("data-fast", "");
               clearTimeout(speedTimer);
               speedTimer = window.setTimeout(() => experience.removeAttribute("data-fast"), 180);
            }
            step(sign);
            return;
         }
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
         if (slots() && transitioning()) return;
         if (!frame && entrance?.playState !== "running") return;
         stop();
         updateSection();
      };
      const onKeyDown = (event: KeyboardEvent) => {
         if (slots() && !event.defaultPrevented && !event.altKey && !event.ctrlKey && !event.metaKey &&
            !(event.target instanceof Element && event.target.closest("input, textarea, select, button, [contenteditable], .bg-tools")) &&
            ["ArrowUp", "ArrowDown", "PageUp", "PageDown", " "].includes(event.key)) {
            event.preventDefault();
            if (!event.repeat) step(event.key.endsWith("Up") || (event.key === " " && event.shiftKey) ? -1 : 1);
            return;
         }
         if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) interrupt();
      };

      const destination = targetTop();
      if (focusTarget) requested?.focus({ preventScroll: true });
      if (motion.matches || (firstVisit && navigationType === "POP")) {
         scrollTo(destination);
      } else {
         // Avoid animating through the entire career history on direct section links.
         if (firstVisit || (experience && Math.abs(destination - container.scrollTop) > 2 * container.clientHeight)) {
            const travel = Math.min(160, container.clientHeight * .22);
            const direction = firstVisit ? stepDirection : Math.sign(destination - container.scrollTop);
            scrollTo(clamp(destination - direction * travel));
            if (Math.abs(destination - container.scrollTop) <= 1) {
               // At a scroll boundary, move the incoming page in the travel direction.
               entrance = container.animate([
                  { opacity: .8, translate: `0 ${direction * 24}px` },
                  { opacity: 1, translate: "0 0" },
               ], { duration: 220, easing: "cubic-bezier(.22,.76,.24,1)" });
            }
         }
         if (Math.abs(destination - container.scrollTop) > 1) {
            // Keep the dock pointed at the selected chapter while passing intermediate headings.
            navigating = true;
            onSectionChange(target);
            animateTo(destination, slots() && !firstVisit ? durationFor(destination) : 240);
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
         clearTimeout(speedTimer);
         experience?.removeAttribute("data-fast");
         resize.disconnect();
         container.removeEventListener("scroll", updateSection);
         container.removeEventListener("wheel", onWheel);
         container.removeEventListener("pointerdown", interrupt);
         container.removeEventListener("keydown", onKeyDown);
      };
   }, [focusTarget, locationKey, navigationType, onSectionChange, scrollport, stepDirection, target]);
}

const profile = [
   ["Diseño de producto", "Me interesa reducir los pasos entre detectar un cambio, entender qué pasó y decidir cómo actuar."],
   ["Desarrollo full stack", "Exploro cómo conectar interfaces con datos y servicios, y cómo mostrar el resultado de cada solicitud."],
   ["Prototipado interactivo", "Uso recorridos guiados y entornos 3D para mostrar cómo se comporta una idea en situaciones concretas."],
] as const;

function PortfolioGallery({ params, overviewSection, onSectionChange }: {
   overviewSection: PortfolioOverviewSectionId;
   params: URLSearchParams;
   onSectionChange: (section: PortfolioOverviewSectionId) => void;
}) {
   const { hash } = useLocation();
   const scrollport = useRef<HTMLDivElement>(null);
   const preferences = useCoverPreferences();

   const requested = PORTFOLIO_OVERVIEW_SECTIONS.find(({ id }) => `#${id}` === hash);
   usePortfolioScroll(scrollport, requested?.id ?? "portada", onSectionChange, Boolean(requested));

   return <div ref={scrollport} className="portfolio-gallery">
      <div className="portfolio-ascent">
         <div className="portfolio-backdrop"><SakuraScene showcase settings={preferences.state.scenery} /></div>
         <section id="portada" data-portfolio-section tabIndex={-1} className="portfolio-cover bg-lab" aria-label="Portada">
            <PortfolioCover preferences={preferences} />
         </section>
         <ExperienceJourney active={overviewSection === "experiencia"} preferences={preferences.state} />
      </div>
      <section id="sobre-mi" data-portfolio-section tabIndex={-1} className="portfolio-gallery-content" aria-labelledby="portfolio-about-title">
         <h2 id="portfolio-about-title">Potenciales</h2>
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
            return <section key={entry.id} id={entry.id} data-portfolio-section aria-labelledby={`${entry.id}-title`} className="portfolio-chapter">
               <header className="portfolio-article-header">
                  <h2 id={`${entry.id}-title`}>{entry.title}</h2>
                  <p>{entry.description}</p>
               </header>
               {isPoultry && (entry.id === "business" ? <Business /> : <Architecture />)}
            </section>;
         })}
         {simulation && <section id={SIMULATION.id} data-portfolio-section aria-labelledby="simulation-title" className="portfolio-chapter">
            {isPoultry ? <DemoPreview demoLink={demoLink} /> : <div className="portfolio-demo-preview">
               <div className="portfolio-demo-preview-art">
                  <PortfolioLandscape id={project.landscapeId ?? project.id} />
               </div>
               <div className="portfolio-demo-preview-copy portfolio-article-header">
                  <h2 id="simulation-title">{simulation.title}</h2>
                  <p>{simulation.description}</p>
                  <Link className="portfolio-gallery-action portfolio-hero-action" to={demoLink}>
                     <Play size={18} aria-hidden="true" /> Iniciar recorrido
                  </Link>
               </div>
            </div>}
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

export default function PortfolioOverview({ target, project, params, overviewSection, onSectionChange, onOverviewSectionChange }: {
   overviewSection: PortfolioOverviewSectionId;
   target?: PortfolioSectionId;
   project?: PortfolioProject;
   params: URLSearchParams;
   onSectionChange: (section?: PortfolioSectionId) => void;
   onOverviewSectionChange: (section: PortfolioOverviewSectionId) => void;
}) {
   if (!project) return <PortfolioGallery overviewSection={overviewSection} params={params} onSectionChange={onOverviewSectionChange} />;
   return <PortfolioProjectPage key={project.id} project={project} params={params} target={target} onSectionChange={onSectionChange} />;
}
