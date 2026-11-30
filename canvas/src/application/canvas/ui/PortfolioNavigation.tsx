import { useId, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { Boxes, ChartNoAxesCombined, ChevronDown, ChevronRight, Mail, Menu, Play, Search, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import portfolioAvatar from "@/assets/images/portfolio-avatar.png";
import story from "../data/environment-story.json";
import { POULTRY_PROJECT, SIMULATION, searchPortfolio, type PortfolioSection, type PortfolioSectionId, type SearchPopularity } from "../data/portfolioProjects";
import "./canvas-navigation.css";

const { developerCredit } = story.ui;
const sectionIcons = {
   business: ChartNoAxesCombined,
   architecture: Boxes,
   simulation: Play,
};

type Tag = "project" | "section";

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

export default function PortfolioNavigation({ section, onSimulation }: {
   section: PortfolioSection;
   onSimulation: () => void;
}) {
   const [params] = useSearchParams();
   const [open, setOpen] = useState(false);
   const [projectOpen, setProjectOpen] = useState(true);
   const [query, setQuery] = useState("");
   const [searchOpen, setSearchOpen] = useState(false);
   const [popularity, setPopularity] = useState(readSearchPopularity);
   const [dismissed, setDismissed] = useState<{ section: PortfolioSectionId; tags: Tag[] }>();
   const menuButton = useRef<HTMLButtonElement>(null);
   const handlePointer = useRef<{ id: number; x: number; y: number } | null>(null);
   const suppressHandleClick = useRef(false);
   const searchInput = useRef<HTMLInputElement>(null);
   const resultsList = useRef<HTMLUListElement>(null);
   const menuId = useId();
   const sectionsId = useId();
   const results = searchOpen ? searchPortfolio(query, popularity) : [];
   const tags = dismissed?.section === section.id ? dismissed.tags : [];

   const projectHref = (id: PortfolioSectionId) => {
      const next = new URLSearchParams(params);
      next.set("portfolio", id);
      next.delete("canvasSection");
      next.delete("labModel");
      next.delete("portraitLab");
      return `?${next}`;
   };

   const select = (event: MouseEvent<HTMLAnchorElement>, id: PortfolioSectionId) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const fromSearch = event.currentTarget.closest(".canvas-search-results") !== null;
      if (fromSearch) {
         const next = { ...popularity, [id]: (popularity[id] ?? 0) + 1 };
         setPopularity(next);
         try {
            localStorage.setItem(popularityKey, JSON.stringify(next));
         } catch {
            // In-memory counts still work when browser storage is unavailable.
         }
      }
      setQuery("");
      setSearchOpen(false);
      setDismissed(undefined);
      if (id === SIMULATION.id) onSimulation();
      if (open && window.matchMedia("(max-width: 660px)").matches) {
         setOpen(false);
         menuButton.current?.focus();
      } else if (fromSearch) {
         searchInput.current?.focus();
         setSearchOpen(false);
      }
   };

   const removeTag = (tag: Tag) => {
      setDismissed({ section: section.id, tags: [...tags, tag] });
      searchInput.current?.focus();
   };

   const openSidebarFromHandle = () => {
      setOpen(true);
      menuButton.current?.focus();
   };

   const resetHandleDrag = (event: PointerEvent<HTMLButtonElement>) => {
      if (handlePointer.current?.id !== event.pointerId) return;
      handlePointer.current = null;
      event.currentTarget.style.removeProperty("--sidebar-handle-offset");
   };

   return <>
      <header className="canvas-site-header">
         <div className="canvas-site-brand">
            <button ref={menuButton} type="button" className="canvas-menu-trigger" aria-label="Menú de proyectos" aria-expanded={open} aria-controls={menuId}
               onClick={() => setOpen(!open)} onKeyDown={event => {
                  if (event.key === "Escape" && open) { event.preventDefault(); setOpen(false); }
               }}><Menu size={22} aria-hidden="true" /></button>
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
         </div>
         <form className="canvas-site-search" role="search" onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);
         }} onKeyDown={event => {
            if (event.key === "Escape" && searchOpen) {
               event.preventDefault();
               searchInput.current?.focus();
               setSearchOpen(false);
            }
         }} onSubmit={event => {
            event.preventDefault();
            setSearchOpen(true);
            const firstResult = results[0];
            if (searchOpen && query.trim() && firstResult && !firstResult.project.sample) {
               resultsList.current?.querySelector("a")?.click();
            }
         }}>
            <div className="canvas-search-field">
               <div className="canvas-search-tags">
                  {!tags.includes("project") && <span className="canvas-search-tag">
                     <img src={POULTRY_PROJECT.logo} alt="" /><span>{POULTRY_PROJECT.title}</span>
                     <button type="button" aria-label={`Quitar etiqueta ${POULTRY_PROJECT.title}`} onClick={() => removeTag("project")}><X size={13} aria-hidden="true" /></button>
                  </span>}
                  {!tags.includes("section") && <span className="canvas-search-tag">
                     <span>{section.title}</span>
                     <button type="button" aria-label={`Quitar etiqueta ${section.title}`} onClick={() => removeTag("section")}><X size={13} aria-hidden="true" /></button>
                  </span>}
               </div>
               <input ref={searchInput} type="search" placeholder="Buscar proyectos" aria-label="Buscar proyectos" value={query}
                  onFocus={() => setSearchOpen(true)} onClick={() => setSearchOpen(true)}
                  onChange={event => { setQuery(event.target.value); setSearchOpen(true); }}
                  onKeyDown={event => {
                     if (event.key === "ArrowDown") {
                        event.preventDefault();
                        if (searchOpen) resultsList.current?.querySelector("a")?.focus();
                        else setSearchOpen(true);
                     }
                  }} />
               <button type="submit" className="canvas-search-submit" aria-label="Buscar"><Search size={19} aria-hidden="true" /></button>
            </div>
            {searchOpen && <div className="canvas-search-results">
               {query.trim() && <p className="sr-only" role="status">{results.length === 1 ? "1 proyecto encontrado" : `${results.length} proyectos encontrados`}</p>}
               {results.length === 0 ? <p className="canvas-search-empty">No se encontraron proyectos ni subsecciones.</p> :
                  <ul ref={resultsList} aria-label={query.trim() ? "Resultados de búsqueda" : "Sugerencias de búsqueda"}>
                     {results.map(({ project, sections }) => <li key={project.id}>
                        <div className="canvas-search-result">
                           {project.logo ? <img src={project.logo} alt="" /> : <span className="canvas-result-mark" aria-hidden="true">{project.mark}</span>}
                           <div><strong>{project.title}</strong><small>{project.description}</small></div>
                           {project.sample && <span className="canvas-result-sample">De muestra</span>}
                        </div>
                        {sections.length > 0 && <ul className="canvas-search-sections" aria-label={`Subsecciones de ${project.title}`}>
                           {sections.map(entry => {
                              const Icon = sectionIcons[entry.id];
                              const label = <>
                                 <Icon size={16} aria-hidden="true" />
                                 <span>{entry.title}</span>
                              </>;
                              return <li key={entry.id}>
                                 {project.sample ?
                                    <div className="canvas-search-section canvas-search-section-sample">{label}</div> :
                                    <Link className="canvas-search-section" to={projectHref(entry.id)} onClick={event => select(event, entry.id)}>{label}</Link>}
                              </li>;
                           })}
                        </ul>}
                     </li>)}
                  </ul>}
            </div>}
         </form>
         <div className="canvas-site-profile" role="group" aria-label="Contacto">
            <a href={developerCredit.githubUrl} target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub">
               <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.05c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.73 1.16 1.73 1.16.61 1.1 1.76 1.54 2.83 1.11.1-.47.37-.89.68-1.13-2.5-.29-5.13-1.25-5.13-5.56 0-1.23.44-2.24 1.16-3.03-.12-.29-.5-1.43.11-2.98 0 0 .95-.3 3.1 1.16a10.8 10.8 0 0 1 5.64 0c2.15-1.46 3.1-1.16 3.1-1.16.61 1.55.23 2.69.11 2.98.72.79 1.16 1.8 1.16 3.03 0 4.32-2.63 5.27-5.15 5.55.4.35.77 1.04.77 2.09v3.05c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z" /></svg>
            </a>
            <a href={developerCredit.linkedinUrl} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" title="LinkedIn">
               <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.45 2H3.55C2.7 2 2 2.67 2 3.5v17c0 .83.7 1.5 1.55 1.5h16.9c.86 0 1.55-.67 1.55-1.5v-17c0-.83-.69-1.5-1.55-1.5ZM7.94 18.74H4.97V9.2h2.97v9.54ZM6.46 7.9a1.72 1.72 0 1 1 0-3.44 1.72 1.72 0 0 1 0 3.44Zm12.28 10.84h-2.97V14.1c0-1.1-.02-2.53-1.54-2.53-1.55 0-1.78 1.2-1.78 2.45v4.72H9.48V9.2h2.85v1.3h.04a3.12 3.12 0 0 1 2.81-1.54c3 0 3.56 1.98 3.56 4.55v5.23Z" /></svg>
            </a>
            <a href={`mailto:${developerCredit.email}`} aria-label="Correo electrónico" title="Correo electrónico"><Mail aria-hidden="true" /></a>

         </div>
      </header>
      {!open && <button type="button" className="canvas-sidebar-handle" aria-label="Abrir menú de proyectos"
         aria-expanded={false} aria-controls={menuId} title="Abrir o arrastrar hacia la derecha"
         onClick={event => {
            if (event.detail === 0 || !suppressHandleClick.current) openSidebarFromHandle();
         }}
         onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            suppressHandleClick.current = false;
            handlePointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
         }}
         onPointerMove={event => {
            const pointer = handlePointer.current;
            if (pointer?.id !== event.pointerId) return;
            const offset = Math.min(48, Math.max(0, event.clientX - pointer.x));
            event.currentTarget.style.setProperty("--sidebar-handle-offset", `${offset}px`);
         }}
         onPointerUp={event => {
            const pointer = handlePointer.current;
            if (pointer?.id !== event.pointerId) return;
            const distanceX = event.clientX - pointer.x;
            const distanceY = Math.abs(event.clientY - pointer.y);
            suppressHandleClick.current = Math.max(Math.abs(distanceX), distanceY) > 10;
            resetHandleDrag(event);
            if (distanceX >= 32 && distanceX > distanceY) openSidebarFromHandle();
         }}
         onPointerCancel={resetHandleDrag}
         onLostPointerCapture={resetHandleDrag}>
         <ChevronRight size={16} aria-hidden="true" />
      </button>}
      <nav id={menuId} className="canvas-nav-drawer" data-open={open} inert={!open} aria-label="Proyectos" onKeyDown={event => {
         if (event.key !== "Escape") return;
         event.preventDefault();
         setOpen(false);
         menuButton.current?.focus();
      }}>
         <button type="button" className="canvas-project-toggle" aria-expanded={projectOpen} aria-controls={sectionsId} onClick={() => setProjectOpen(!projectOpen)}>
            <img src={POULTRY_PROJECT.logo} alt="" /><span>{POULTRY_PROJECT.title}</span><ChevronDown size={15} aria-hidden="true" />
         </button>
         <ul id={sectionsId} className="canvas-project-sections" hidden={!projectOpen}>{POULTRY_PROJECT.sections.map(entry => {
            const Icon = sectionIcons[entry.id];
            const hintId = `${sectionsId}-${entry.id}`;
            return <li key={entry.id}>
               <Link to={projectHref(entry.id)} aria-current={entry.id === section.id ? "page" : undefined} aria-describedby={hintId}
                  onClick={event => select(event, entry.id)}>
                  <Icon size={17} aria-hidden="true" /><span>{entry.title}</span>
                  <small id={hintId}>{entry.description}</small>
               </Link>
            </li>;
         })}</ul>
      </nav>
   </>;
}
