import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Boxes, ChartNoAxesCombined, ChevronRight, LayoutGrid, Mail, Play, Search, SlidersHorizontal, X } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import portfolioAvatar from "@/assets/images/portfolio-avatar.png";
import portfolioLandscapes from "@/assets/images/portfolio-landscapes.svg?no-inline";
import signatureErasingHand from "@/assets/images/signature-erasing-hand.webp";
import KeyboardShortcuts from "@/components/keyboard-shortcuts/KeyboardShortcuts";
import { useGlobalShortcut } from "@/components/keyboard-shortcuts/useGlobalShortcut";
import { focusSearchShortcut, portfolioShortcutGroups, toggleHelpShortcut } from "@/components/keyboard-shortcuts/portfolioShortcuts";
import { useSearchKeyboard } from "@/components/keyboard-shortcuts/useSearchKeyboard";
import story from "../data/environment-story.json";
import { POULTRY_PROJECT, PORTFOLIO_PROJECTS, PORTFOLIO_TITLE, PROJECT_FOCUS_LABELS, SIMULATION, portfolioHref, searchPortfolio, type PortfolioProject, type PortfolioSection, type PortfolioSectionId, type ProjectFocus, type SearchPopularity } from "../data/portfolioProjects";
import "./canvas-navigation.css";

const { developerCredit } = story.ui;
const sectionIcons = {
   business: ChartNoAxesCombined,
   architecture: Boxes,
   simulation: Play,
};
const compactSectionLabels = {
   business: "Propuesta",
   architecture: "Arquitectura",
   simulation: "Demostración",
};
const projectFocusOptions = Object.keys(PROJECT_FOCUS_LABELS) as ProjectFocus[];
const searchTrailLength = 75;
const searchTrailSteps = 64;
const searchTrail = Array.from({ length: searchTrailSteps }, (_, index) => ({
   length: searchTrailLength * (searchTrailSteps - index) / searchTrailSteps,
   // Compensate for the opacity of the strokes already underneath this one.
   opacity: 1 / (searchTrailSteps - index),
}));

type SearchGesture = { id: number; tool: "pen" | "eraser"; from: number; to: number };

function PortfolioIcon() {
   const shineId = useId();

   return <svg className="canvas-portfolio-icon" width="20.9" height="20.9" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
         <linearGradient id={shineId} gradientUnits="userSpaceOnUse" x1="-14" y1="24" x2="0" y2="28" spreadMethod="pad">
            <stop stopColor="white" stopOpacity="0" />
            <stop offset=".5" stopColor="white" stopOpacity=".75" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
         </linearGradient>
      </defs>
      <path fill="#04d57f" d="M16 0 32 16 16 32 0 16Z" />
      <path fill="#9adf55" d="M16 0V21.6L0 16Z" />
      <path fill="#04aa91" d="M32 16 16 32V21.6Z" />
      <g className="canvas-portfolio-icon-shine">
         <rect x="-24" width="32" height="32" fill={`url(#${shineId})`} />
      </g>
   </svg>;
}

function ProjectIcon({ project }: { project: PortfolioProject }) {
   if (project.id === POULTRY_PROJECT.id) return <img className="canvas-project-landscape" src={POULTRY_PROJECT.logo} alt="" />;
   return <svg className="canvas-project-landscape" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <use href={`${portfolioLandscapes}#${project.landscapeId ?? project.id}`} />
   </svg>;
}

function indicatorShape(bend: number) {
   const joints = [0, 25, 50, 75, 100].map((y, index) => ({
      y,
      x: index % 2 === Number(bend < 0) ? 0 : Math.abs(bend),
   }));
   const left = joints.map(({ x, y }) => `${x}px ${y}%`);
   const right = joints.reverse().map(({ x, y }) => `${x + 3}px ${y}%`);
   return `polygon(${[...left, ...right].join(", ")})`;
}

function NavigationIndicator({ destination }: { destination: string }) {
   const indicator = useRef<HTMLSpanElement>(null);
   const shape = useRef<HTMLSpanElement>(null);
   const position = useRef<{ x: number; y: number; height: number }>(null);
   const previousDestination = useRef<string>(null);
   const slide = useRef<Animation>(null);
   const zigzag = useRef<Animation>(null);

   useLayoutEffect(() => {
      const marker = indicator.current;
      const stripe = shape.current;
      const nav = marker?.parentElement;
      if (!marker || !stripe || !nav) return;

      const tabs = nav.querySelector<HTMLElement>(".canvas-project-sections");
      const catalog = nav.querySelector<HTMLElement>(".canvas-project-catalog");
      const fromNavigation = previousDestination.current !== destination;
      previousDestination.current = destination;

      function place(animate: boolean) {
         if (!marker) return;
         const usesTabs = Boolean(tabs?.getClientRects().length);
         const usesRail = catalog && getComputedStyle(catalog).position === "static";
         const visibleNav = usesTabs ? tabs : usesRail ? catalog : undefined;
         const active = visibleNav?.querySelector<HTMLElement>('a[aria-current="page"]');
         if (!active) {
            marker.hidden = true;
            position.current = null;
            slide.current?.cancel();
            zigzag.current?.cancel();
            return;
         }
         const next = { x: usesTabs ? active.offsetLeft : 0, y: active.offsetTop, height: active.offsetHeight };
         const prior = position.current;
         if (prior && next.x === prior.x && next.y === prior.y && next.height === prior.height) return;

         const computed = getComputedStyle(marker);
         const start = { transform: computed.transform, height: computed.height };
         slide.current?.cancel();
         position.current = next;
         const end = { transform: `translate(${next.x}px, ${next.y}px)`, height: `${next.height}px` };
         marker.style.transform = end.transform;
         marker.style.height = end.height;
         marker.hidden = false;

         if (!prior || !animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
         slide.current = marker.animate([start, end], {
            duration: 380,
            easing: "cubic-bezier(.22,.76,.24,1)",
         });
      }

      place(fromNavigation);
      if (fromNavigation) {
         const start = getComputedStyle(stripe).clipPath;
         zigzag.current?.cancel();
         if (slide.current?.playState === "running") {
            const bends = [9, -8, 6, -4, 2, 0];
            zigzag.current = stripe.animate([
               { clipPath: start },
               ...bends.map(bend => ({ clipPath: indicatorShape(bend) })),
            ], { duration: 390 });
         }
      }

      const layout = new ResizeObserver(() => place(slide.current?.playState === "running"));
      layout.observe(nav);
      if (tabs) layout.observe(tabs);
      if (catalog) layout.observe(catalog);
      catalog?.querySelectorAll(".canvas-project-submenu").forEach(submenu => layout.observe(submenu));
      return () => layout.disconnect();
   }, [destination]);

   return <span ref={indicator} className="canvas-navigation-indicator" aria-hidden="true" hidden>
      <span ref={shape} style={{ clipPath: indicatorShape(0) }} />
   </span>;
}

const popularityKey = "poultry-track:portfolio-search-popularity";

function readSearchPopularity(): SearchPopularity {
   try {
      const saved = JSON.parse(localStorage.getItem(popularityKey) ?? "{}");
      const popularity: SearchPopularity = {};
      for (const { id } of POULTRY_PROJECT.sections) {
         const count = saved?.[id];
         if (Number.isSafeInteger(count) && count > 0) popularity[id] = count;
      }
      return popularity;
   } catch {
      return {};
   }
}

export default function PortfolioNavigation({ section, project, onSimulation }: {
   section?: PortfolioSection;
   project?: PortfolioProject;
   onSimulation: () => void;
}) {
   const [params] = useSearchParams();
   const navigate = useNavigate();
   const [projectsOpen, setProjectsOpen] = useState(false);
   const [query, setQuery] = useState("");
   const [searchGesture, setSearchGesture] = useState<SearchGesture>();
   const [searchOpen, setSearchOpen] = useState(false);
   const [expandAll, setExpandAll] = useState(true);
   const [filtersOpen, setFiltersOpen] = useState(false);
   const [focusFilter, setFocusFilter] = useState<ProjectFocus>();
   const [popularity, setPopularity] = useState(readSearchPopularity);
   const brand = useRef<HTMLButtonElement>(null);
   const nav = useRef<HTMLElement>(null);
   const catalogId = useId();
   const filtersId = useId();
   const resultsId = useId();
   const searchForm = useRef<HTMLFormElement>(null);
   const searchInput = useRef<HTMLInputElement>(null);
   const searchMeasure = useRef<HTMLSpanElement>(null);
   const gestureId = useRef(0);
   const resultsList = useRef<HTMLUListElement>(null);
   const searchKeyboard = useSearchKeyboard({ input: searchInput, results: resultsList, open: searchOpen, setOpen: setSearchOpen });
   useGlobalShortcut(focusSearchShortcut, searchKeyboard.focusSearch);
   const { includesOverview, projects: results } = searchOpen ? searchPortfolio(query, popularity, focusFilter) : { includesOverview: false, projects: [] };
   const hasQuery = Boolean(query.trim());
   if (!hasQuery) {
      const activeResultIndex = results.findIndex(result => result.project.id === project?.id);
      if (activeResultIndex > 0) results.unshift(...results.splice(activeResultIndex, 1));
   }
   const resultCount = results.length + Number(includesOverview);
   const filtersExpanded = searchOpen && filtersOpen;
   const hasSearchCriteria = hasQuery || Boolean(focusFilter);
   const destination = project ? `${project.id}/${section?.id ?? "index"}` : "overview";

   useEffect(() => {
      if (!searchOpen) return;
      const closeOutside = (event: PointerEvent) => {
         if (event.target instanceof Node && !searchForm.current?.contains(event.target) &&
            !(event.target instanceof Element && event.target.closest(".keyboard-shortcuts-dialog"))) {
            setSearchOpen(false);
         }
      };
      document.addEventListener("pointerdown", closeOutside);
      return () => document.removeEventListener("pointerdown", closeOutside);
   }, [searchOpen]);

   useEffect(() => {
      if (!projectsOpen) return;
      const closeOutside = (event: PointerEvent) => {
         if (!(event.target instanceof Node) || brand.current?.contains(event.target) || nav.current?.contains(event.target)) return;
         setProjectsOpen(false);
      };
      const closeWithEscape = (event: KeyboardEvent) => {
         if (event.key !== "Escape" || event.defaultPrevented) return;
         if (nav.current?.contains(document.activeElement)) brand.current?.focus();
         setProjectsOpen(false);
      };
      document.addEventListener("pointerdown", closeOutside);
      document.addEventListener("keydown", closeWithEscape);
      return () => {
         document.removeEventListener("pointerdown", closeOutside);
         document.removeEventListener("keydown", closeWithEscape);
      };
   }, [projectsOpen]);

   const select = (event: MouseEvent<HTMLAnchorElement>, projectId?: string, sectionId?: PortfolioSectionId) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const fromSearch = event.currentTarget.closest(".canvas-search-results") !== null;
      if (fromSearch && sectionId && projectId === POULTRY_PROJECT.id) {
         const next = { ...popularity, [sectionId]: (popularity[sectionId] ?? 0) + 1 };
         setPopularity(next);
         try {
            localStorage.setItem(popularityKey, JSON.stringify(next));
         } catch {
            // In-memory counts still work when browser storage is unavailable.
         }
      }
      setQuery("");
      if (fromSearch) {
         const focused = document.activeElement;
         if (focused instanceof HTMLElement && searchForm.current?.contains(focused)) focused.blur();
         setSearchGesture(undefined);
      }
      setSearchOpen(false);
      if (!projectId || fromSearch || nav.current?.querySelector(".canvas-project-sections")?.getClientRects().length) setProjectsOpen(false);
      if (projectId === POULTRY_PROJECT.id && sectionId === SIMULATION.id) onSimulation();
   };

   const closeSelection = (remainingProjectId?: string) => {
      searchInput.current?.focus();
      setSearchOpen(false);
      setProjectsOpen(false);
      void navigate(portfolioHref(params, remainingProjectId));
   };

   const updateQuery = (value: string, caret: number, inputType = "", inserted = "") => {
      const input = searchInput.current;
      const measure = searchMeasure.current;
      if (value !== query && input && measure && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
         const isDeletion = inputType.startsWith("delete") || (!inputType && value.length < query.length);
         const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(input);
         const padding = parseFloat(paddingInlineStart);
         const limit = input.clientWidth - parseFloat(paddingInlineEnd);
         const scroll = input.scrollLeft;
         const position = (text: string) => {
            measure.textContent = text;
            const x = padding + measure.getBoundingClientRect().width - scroll;
            return Math.max(padding, Math.min(x, limit));
         };
         const previousText = isDeletion ? query.slice(0, caret + query.length - value.length) : value.slice(0, caret - inserted.length);
         setSearchGesture({ id: ++gestureId.current, tool: isDeletion ? "eraser" : "pen",
            from: position(previousText), to: position(value.slice(0, caret)) });
      }
      setQuery(value);
      setSearchOpen(true);
   };

   const sectionLinks = (owner: PortfolioProject) => <>
      <li>
         <Link to={portfolioHref(params, owner.id)} aria-label="Resumen"
            aria-current={owner.id === project?.id && !section ? "page" : undefined}
            onClick={event => select(event, owner.id)}>
            <LayoutGrid size={17} aria-hidden="true" />
            <span className="canvas-project-label canvas-project-summary-label">Resumen</span>
         </Link>
      </li>
      {owner.sections.map(entry => {
         const Icon = sectionIcons[entry.id];
         return <li key={entry.id}>
            <Link to={portfolioHref(params, owner.id, entry.id)} aria-label={entry.title}
               aria-current={owner.id === project?.id && entry.id === section?.id ? "page" : undefined}
               onClick={event => select(event, owner.id, entry.id)}>
               <Icon size={17} aria-hidden="true" />
               <span className="canvas-project-label">{entry.title}</span>
               <span className="canvas-project-compact-label">{owner.sample ? entry.title : compactSectionLabels[entry.id]}</span>
            </Link>
         </li>;
      })}
   </>;

   const searchSectionLink = (owner: PortfolioProject, entry: PortfolioSection, current: boolean, primary: boolean) => {
      const Icon = sectionIcons[entry.id];
      return <Link className="canvas-search-section" to={portfolioHref(params, owner.id, entry.id)}
         aria-current={current ? "page" : undefined}
         data-search-primary={primary || undefined}
         onClick={event => select(event, owner.id, entry.id)}>
         <Icon size={16} aria-hidden="true" />
         <span>{entry.title}</span>
      </Link>;
   };

   return <>
      <link rel="preload" as="image" href={signatureErasingHand} media="(prefers-reduced-motion: no-preference)" />
      <header className="canvas-site-header">
         <button ref={brand} type="button" className="canvas-site-brand" aria-label={`${developerCredit.name} · Menú de proyectos`}
            aria-controls={catalogId} aria-expanded={projectsOpen} onClick={() => setProjectsOpen(open => !open)}>
            <span className="canvas-site-title">
               <span className="canvas-signature-logo">
                  <img src={portfolioAvatar} alt="" />
                  <svg viewBox="0 0 34 34" aria-hidden="true">
                     <path className="canvas-signature-logo-ring" pathLength="1" d="M17 33 A16 16 0 1 1 17 1 A16 16 0 1 1 17 33" />
                     <path className="canvas-signature-logo-portrait" pathLength="1" d="M11 27 C8 25 7 22 8 19 C5 15 7 12 9 10 C8 7 13 5 16 6 C19 4 23 6 25 10 C28 12 29 16 26 19 C27 23 25 25 23 26 C19 30 16 30 13 27" />
                  </svg>
               </span>
               <span className="canvas-site-name">
                  <span className="canvas-signature-writing">
                     <span className="canvas-signature-ink">{developerCredit.name}</span>
                     <span className="canvas-signature-hand" aria-hidden="true">
                        <span className="canvas-signature-grip" />
                     </span>
                  </span>
                  <span className="canvas-signature-period" aria-hidden="true">.</span>
               </span>
            </span>
         </button>
         <form ref={searchForm} className="canvas-site-search keyboard-focus-scope" role="search" onBlur={event => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && !event.relatedTarget.closest(".keyboard-shortcuts-dialog")) {
               setSearchOpen(false);
            }
         }} onKeyDown={searchKeyboard.onKeyDown} onSubmit={event => {
            event.preventDefault();
            searchInput.current?.blur();
            setSearchGesture(undefined);
            setSearchOpen(true);
            if (searchOpen && hasQuery) {
               const firstResult = resultsList.current?.firstElementChild;
               const destination = firstResult?.querySelector<HTMLAnchorElement>("a[data-search-primary]") ?? firstResult?.querySelector("a");
               destination?.click();
            }
         }}>
            <div className="canvas-search-field keyboard-focus-trail">
               <div className="canvas-search-tags">
                  {project && <span className="canvas-search-tag">
                     <ProjectIcon project={project} />
                     <span>{project.title}</span>
                     <button type="button" aria-label={`Cerrar proyecto ${project.title}`} onClick={() => closeSelection()}><X size={13} aria-hidden="true" /></button>
                  </span>}
                  {section && <span className="canvas-search-tag">
                     <span>{section.title}</span>
                     <button type="button" aria-label={`Cerrar sección ${section.title}`} onClick={() => closeSelection(project?.id)}><X size={13} aria-hidden="true" /></button>
                  </span>}
               </div>
               <div className="canvas-search-entry">
                  <input ref={searchInput} type="text" role="searchbox" enterKeyHint="search" placeholder="Buscar proyectos"
                     aria-label="Buscar proyectos" value={query} aria-keyshortcuts={focusSearchShortcut.alternatives[0].join("+")}
                     onFocus={() => setSearchOpen(true)} onClick={() => setSearchOpen(true)}
                     onChange={event => {
                        const { value, selectionStart } = event.currentTarget;
                        const change = event.nativeEvent as InputEvent;
                        updateQuery(value, selectionStart ?? value.length, change.inputType, change.data ?? "");
                     }} />
                  {query && <button type="button" className="canvas-search-clear" aria-label="Borrar búsqueda" onClick={() => {
                     searchInput.current?.focus();
                     updateQuery("", 0, "deleteContentBackward");
                  }}><X size={13} aria-hidden="true" /></button>}
                  <span ref={searchMeasure} className="canvas-search-measure" aria-hidden="true" />
                  {searchGesture && <span key={searchGesture.id} className="canvas-search-hand" data-tool={searchGesture.tool}
                     aria-hidden="true" onAnimationEnd={() => setSearchGesture(undefined)}
                     style={{ left: searchGesture.to, "--search-hand-travel": `${searchGesture.from - searchGesture.to}px` } as CSSProperties} />}
               </div>
               <button type="button" className="canvas-search-filter-toggle" aria-controls={filtersId}
                  data-active={Boolean(focusFilter)} aria-label={focusFilter ? `Filtros (${PROJECT_FOCUS_LABELS[focusFilter]})` : undefined}
                  aria-expanded={filtersExpanded} onClick={() => {
                     setFiltersOpen(!filtersExpanded);
                     setSearchOpen(true);
                  }}>
                  <SlidersHorizontal size={16} aria-hidden="true" />
                  <span>Filtros</span>
               </button>
               <button type="submit" className="canvas-search-submit" aria-label="Buscar"><Search size={19} aria-hidden="true" /></button>
               <svg className="keyboard-focus-trail-border" aria-hidden="true" focusable="false">
                  {searchTrail.map(({ length, opacity }) => <rect key={length} pathLength="100"
                     strokeDasharray={`0 ${100 - length} ${length} 0`} strokeOpacity={opacity} />)}
               </svg>
            </div>
            <div className="canvas-search-popover" hidden={!searchOpen}>
               <div id={filtersId} className="canvas-search-filters" hidden={!filtersExpanded}>
                  <fieldset className="canvas-search-filter-options">
                     <legend>Enfoque del proyecto</legend>
                     {[undefined, ...projectFocusOptions].map(value => <label key={value ?? "all"} className="canvas-search-filter-option">
                        <input type="radio" name={filtersId} value={value ?? "all"} checked={focusFilter === value}
                           onChange={() => setFocusFilter(value)} />
                        {value ? PROJECT_FOCUS_LABELS[value] : "Todos"}
                     </label>)}
                  </fieldset>
               </div>
               {results.some(result => !result.preferSection && result.sections.length > 0) && <div className="canvas-search-actions">
                  <button type="button" aria-controls={resultsId} aria-expanded={expandAll} onClick={() => setExpandAll(value => !value)}>
                     {expandAll ? "Contraer todo" : "Expandir todo"}
                  </button>
               </div>}
               {searchOpen && <div id={resultsId} className="canvas-search-results">
                  {hasSearchCriteria && <p className="sr-only" role="status">{resultCount === 1 ? "1 resultado encontrado" : `${resultCount} resultados encontrados`}</p>}
                  {resultCount === 0 ? <p className="canvas-search-empty">No se encontraron resultados.</p> :
                     <ul ref={resultsList} aria-label={hasSearchCriteria ? "Resultados de búsqueda" : "Sugerencias de búsqueda"}>
                        {includesOverview && <li><Link className="canvas-search-result" to={portfolioHref(params)}
                           data-current={!project} aria-current={!project ? "page" : undefined} onClick={event => select(event)}>
                           <PortfolioIcon />
                           <strong>{PORTFOLIO_TITLE}</strong>
                        </Link></li>}
                        {results.map(({ project: owner, sections, preferSection }) => {
                           const resultId = `${filtersId}-project-${owner.id}`;
                           const isActiveProject = owner.id === project?.id;
                           const activeSection = isActiveProject ? section : undefined;
                           const orderedSections = !hasQuery && activeSection && sections.includes(activeSection)
                              ? [activeSection, ...sections.filter(entry => entry !== activeSection)]
                              : sections;
                           return <li className="canvas-search-group" key={owner.id}>
                              <Link className="canvas-search-result" to={portfolioHref(params, owner.id)}
                                 aria-labelledby={`${resultId}-title`}
                                 aria-describedby={`${resultId}-description ${resultId}-focus`}
                                 data-current={isActiveProject}
                                 aria-current={isActiveProject && !section ? "page" : undefined}
                                 onClick={event => select(event, owner.id)}>
                                 <ProjectIcon project={owner} />
                                 <span>
                                    <strong id={`${resultId}-title`}>{owner.title}</strong>
                                    <small id={`${resultId}-description`}>{owner.description}</small>
                                 </span>
                                 <span id={`${resultId}-focus`} className="canvas-search-result-labels">
                                    {owner.focus.map(value => <span key={value} className="canvas-search-focus-label"
                                       data-focus={value}>{PROJECT_FOCUS_LABELS[value]}</span>)}
                                 </span>
                              </Link>
                              {(expandAll || preferSection) && orderedSections.length > 0 && <ul className="canvas-search-sections" style={{ gridRow: `span ${orderedSections.length}` }}
                                 aria-label={`Subsecciones de ${owner.title}`}>
                                 {orderedSections.map((entry, index) => <li key={entry.id}>
                                    {searchSectionLink(owner, entry, entry === activeSection, preferSection && index === 0)}
                                 </li>)}
                              </ul>}
                           </li>;
                        })}
                     </ul>}
               </div>}
            </div>
         </form>
         <div className="canvas-site-profile" role="group" aria-label="Contacto">
            <a className="canvas-site-social" href={developerCredit.githubUrl} target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub">
               <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.05c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.73 1.16 1.73 1.16.61 1.1 1.76 1.54 2.83 1.11.1-.47.37-.89.68-1.13-2.5-.29-5.13-1.25-5.13-5.56 0-1.23.44-2.24 1.16-3.03-.12-.29-.5-1.43.11-2.98 0 0 .95-.3 3.1 1.16a10.8 10.8 0 0 1 5.64 0c2.15-1.46 3.1-1.16 3.1-1.16.61 1.55.23 2.69.11 2.98.72.79 1.16 1.8 1.16 3.03 0 4.32-2.63 5.27-5.15 5.55.4.35.77 1.04.77 2.09v3.05c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z" /></svg>
            </a>
            <a className="canvas-site-social" href={developerCredit.linkedinUrl} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" title="LinkedIn">
               <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.45 2H3.55C2.7 2 2 2.67 2 3.5v17c0 .83.7 1.5 1.55 1.5h16.9c.86 0 1.55-.67 1.55-1.5v-17c0-.83-.69-1.5-1.55-1.5ZM7.94 18.74H4.97V9.2h2.97v9.54ZM6.46 7.9a1.72 1.72 0 1 1 0-3.44 1.72 1.72 0 0 1 0 3.44Zm12.28 10.84h-2.97V14.1c0-1.1-.02-2.53-1.54-2.53-1.55 0-1.78 1.2-1.78 2.45v4.72H9.48V9.2h2.85v1.3h.04a3.12 3.12 0 0 1 2.81-1.54c3 0 3.56 1.98 3.56 4.55v5.23Z" /></svg>
            </a>
            <a href={`mailto:${developerCredit.email}`} aria-label="Correo electrónico" title="Correo electrónico"><Mail aria-hidden="true" /></a>

         </div>
      </header>
      <nav ref={nav} className="canvas-project-nav" data-expanded={projectsOpen} aria-label="Proyectos del portafolio">
         <NavigationIndicator destination={destination} />
         {project && <ul className="canvas-project-sections" aria-label={`Subsecciones de ${project.title}`}>{sectionLinks(project)}</ul>}
         <ul id={catalogId} className="canvas-project-catalog" aria-label="Catálogo de proyectos">
            <li><Link to={portfolioHref(params)} aria-label={PORTFOLIO_TITLE} aria-current={!project ? "page" : undefined}
               onClick={event => select(event)}>
               <PortfolioIcon /><span className="canvas-project-label">{PORTFOLIO_TITLE}</span>
            </Link></li>
            {PORTFOLIO_PROJECTS.map(owner => <li className="canvas-project-group" key={owner.id} data-current={owner.id === project?.id}>
               <Link className="canvas-project-parent" to={portfolioHref(params, owner.id)} aria-label={owner.title}
                  onClick={event => select(event, owner.id)}>
                  <ProjectIcon project={owner} />
                  <span className="canvas-project-label">{owner.title}</span>
                  <ChevronRight className="canvas-project-chevron" size={14} aria-hidden="true" />
               </Link>
               <div className="canvas-project-submenu" inert={owner.id !== project?.id}>
                  <ul aria-label={`Subsecciones de ${owner.title}`}>{sectionLinks(owner)}</ul>
               </div>
            </li>)}
         </ul>
         <KeyboardShortcuts shortcut={toggleHelpShortcut} groups={portfolioShortcutGroups} title="Atajos de teclado"
            closeLabel="Cerrar atajos" className="canvas-shortcuts-button">
            <span className="canvas-shortcuts-label">Atajos de teclado</span>
         </KeyboardShortcuts>
      </nav>
   </>;
}
