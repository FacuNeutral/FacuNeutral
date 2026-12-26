import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Mouse } from "lucide-react";
import { createPortal } from "react-dom";
import { development, infrastructure, type Experience } from "../data/experiences";
import { MarkerLabel, Portrait, ProjectsLink } from "../background/BackgroundLab";
import type { Preferences } from "../background/useLabPreferences";
import scenes from "../assets/career-scenes.webp";
import farm from "../../iagro/resources/cover.webp";
import "./experience.css";

const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const digits = "0110100100111011010001".repeat(170);
const speedKey = "portfolio:experience-speed";

function savedSpeed() {
   try {
      return localStorage.getItem(speedKey) === "fast";
   } catch {
      return false;
   }
}

function monthIndex(date: string) {
   const [year, month = 1] = date.split("-").map(Number);
   return year * 12 + month - 1;
}

function formatDate(date: string) {
   return date.length === 4 ? date : months[monthIndex(date) % 12] + " " + date.slice(0, 4);
}

function formatDuration(job: Experience, today: number) {
   const end = job.end ? monthIndex(job.end) : today;
   if (job.start.length === 4) {
      const years = Math.floor(end / 12) - Number(job.start);
      return years === 1 ? "1 año" : years + " años";
   }
   const total = end - monthIndex(job.start) + 1;
   const years = Math.floor(total / 12);
   const remaining = total % 12;
   return [
      years && (years === 1 ? "1 año" : years + " años"),
      remaining && (remaining === 1 ? "1 mes" : remaining + " meses"),
   ].filter(Boolean).join(" y ");
}

function Timeline({ jobs, index, today }: { jobs: Experience[]; index: number; today: number }) {
   const job = jobs[index];
   const start = monthIndex(job.start);
   const end = job.end ? monthIndex(job.end) + 1 : today + 1;
   // Keep overlapping contracts on the same monthly scale. Long periods use yearly labels.
   const secondary = jobs === infrastructure;
   const first = secondary ? monthIndex(jobs[0].start) : Math.floor((start - (index ? 4 : 0)) / 6) * 6;
   const span = secondary ? end - first : Math.max(24, Math.ceil((end - first) / 12) * 12);
   const interval = span > 48 ? 12 : span > 24 ? 6 : 3;
   const position = (month: number) => (month - first) * 100 / span + "%";

   return <div className="career-scale" data-long={interval === 12} aria-hidden="true">
      <div className="career-track">
         <div className="career-period" style={{ left: position(start), width: (end - start) * 100 / span + "%" }} />
         {Array.from({ length: span + 1 }, (_, offset) => {
            const month = first + offset;
            const year = Math.floor(month / 12);
            const major = offset % interval === 0;
            const label = !job.end && month === end ? "Hoy" : month % 12 ? months[month % 12] : year;
            return <span key={month} className="career-tick" data-lit={month >= start && month < end}
               style={{ left: position(month) }}>
               {major && <span>{label}</span>}
            </span>;
         })}
         <div className="career-pointer" style={{ left: position(start) }} />
         {jobs.map((other, i) => {
            const month = monthIndex(other.start);
            if (month < first || month > first + span) return null;
            return <div key={other.company} className="career-marker" data-current={i === index}
               style={{ left: position(month) }}>
               {Math.abs(i - index) <= 1 && <div className="career-label" data-end={month > first + span * .85}>
                  <small>{formatDate(other.start)}</small>{other.company}
               </div>}
            </div>;
         })}
      </div>
   </div>;
}

function Scene({ job }: { job: Experience }) {
   const tile = job.tile;
   const style = tile === null
      ? { backgroundImage: `url(${farm})`, backgroundPosition: "84% center", backgroundSize: "cover" }
      : { backgroundImage: `url(${scenes})`, backgroundPosition: `${tile % 3 * 49.6 + .4}% ${Math.floor(tile / 3) * 49.6 + .4}%` };
   return <div className="career-scene" style={style}>
      <span className="career-bits" aria-hidden="true">{digits}</span>
      {job.notes.map(note => <span className="career-note" key={note}>{note}</span>)}
   </div>;
}

// Keep the calendar in chronological order while visiting each branch newest first.
const journey = [development, infrastructure].flatMap(jobs =>
   jobs.map((job, index) => ({ job, jobs, index })).reverse()
);

export default function ExperienceJourney({ preferences, active }: { preferences: Preferences; active: boolean }) {
   const section = useRef<HTMLElement>(null);
   const entry = useRef<HTMLElement>(null);
   const [current, setCurrent] = useState(0);
   const [visible, setVisible] = useState(false);
   const [header, setHeader] = useState<HTMLElement | null>(null);
   const [fast, setFast] = useState(savedSpeed);
   const changeSpeed = (enabled: boolean) => {
      setFast(enabled);
      try {
         localStorage.setItem(speedKey, enabled ? "fast" : "normal");
      } catch {
         // Keep the current selection when browser storage is unavailable.
      }
   };
   const { job, jobs, index } = journey[current];
   const next = jobs[index - 1];
   const secondary = jobs === infrastructure;
   const now = new Date();
   const today = now.getFullYear() * 12 + now.getMonth();

   useLayoutEffect(() => {
      setHeader(section.current!.closest(".canvas-page")!.querySelector<HTMLElement>(".canvas-site-profile"));
      const observer = new IntersectionObserver(([change]) => setVisible(change.isIntersecting));
      observer.observe(section.current!);
      return () => observer.disconnect();
   }, []);

   useLayoutEffect(() => {
      const root = section.current!;
      const gallery = root.closest<HTMLElement>(".portfolio-gallery")!;
      const article = entry.current!;
      const slots = Array.from(root.querySelectorAll<HTMLElement>(".career-slot"));
      const compact = matchMedia("(max-width: 1100px), (max-height: 639px)");
      let width = gallery.clientWidth;
      let height = gallery.clientHeight;
      let inside = false;
      // Only overflow within a long entry moves vertically. The rest of each
      // scroll interval holds the stage still while the timeline advances.
      const sync = () => {
         const offset = gallery.scrollTop - root.offsetTop;
         if (width !== gallery.clientWidth || (width > 1100 && height !== gallery.clientHeight)) return;
         height = gallery.clientHeight;
         inside = offset >= 0 && offset < root.offsetHeight;
         const active = slots.findIndex(slot => offset < slot.offsetTop + slot.offsetHeight - height / 2);
         const selected = active < 0 ? slots.length - 1 : active;
         if (selected !== current) {
            setCurrent(selected);
            return;
         }
         const slot = slots[current];
         const overflow = Math.max(0, slot.offsetHeight - height);
         const shift = Math.min(overflow, Math.max(0, offset - slot.offsetTop));
         article.style.translate = shift ? `0 -${shift}px` : "";
      };
      const measure = () => {
         // Desktop entries have one stop each. Only compact layouts need
         // extra travel for reading the content below the fold.
         slots[current].style.minHeight = compact.matches && article.offsetHeight > gallery.clientHeight
            ? article.offsetHeight + "px" : "";
         sync();
      };
      const resize = () => {
         // Mobile browser chrome changes height during a gesture.
         if (width === gallery.clientWidth && (width <= 1100 || height === gallery.clientHeight)) return;
         width = gallery.clientWidth;
         height = gallery.clientHeight;
         slots.forEach(slot => { slot.style.minHeight = ""; });
         if (inside) gallery.scrollTop = root.offsetTop + slots[current].offsetTop;
         measure();
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(article);
      window.addEventListener("resize", resize);
      gallery.addEventListener("scroll", sync, { passive: true });
      return () => {
         observer.disconnect();
         window.removeEventListener("resize", resize);
         gallery.removeEventListener("scroll", sync);
      };
   }, [current]);

   return <section ref={section} id="experiencia" data-portfolio-section data-speed={fast ? "fast" : "normal"} tabIndex={-1} aria-label="Experiencia">
      <div className="career-stage">
         <article ref={entry} className="career-entry" aria-live="polite" aria-label={job.company}
            style={{ "--career-color": job.color } as CSSProperties}>
            <div className="career-profile">
               <div className="career-summary" key={job.company}>
                  <small>{secondary ? "Redes y soporte técnico" : "Desarrollo web y móvil"}</small>
                  <h2>{job.company}</h2>
                  <p>{formatDate(job.start)} – {job.end ? formatDate(job.end) : "Actualidad"} · {formatDuration(job, today)} · {job.schedule}</p>
                  <ul>{job.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>
               </div>
               <div className="career-avatar bg-stage" data-local-lens data-intro="none">
                  {visible && <Portrait showChestLabel={active} chestLabel="+ 5 años de experiencia" lens={preferences.lens}
                     accentTint={"shirtColor" in job ? job.shirtColor ?? job.color : job.color}
                     dotColor={preferences.dotColor} showBack={preferences.showBack} settings={preferences.settings}
                     fusion={preferences.intro === "fusion"} introSeconds={preferences.intro === "none" ? 0 : preferences.introSeconds / 2}
                     glitchSeconds={preferences.glitch ? preferences.glitchSeconds : 0} />}
               </div>
            </div>
            <Timeline key={Number(secondary)} jobs={jobs} index={index} today={today} />
            <div className="career-copy" key={job.company}>
               <div className="career-heading">
                  <h3>{job.role}</h3>
                  <div className="career-badge" data-secondary={secondary}>
                     <MarkerLabel>{secondary ? "Experiencia complementaria" : development[index].companyType}</MarkerLabel>
                  </div>
               </div>
               <div className="career-value">
                  <small>01 / Valor aportado</small>
                  <h4>{job.headline}</h4>
                  <p>{job.value}</p>
               </div>
               <div className="career-work">
                  <small>02 / Desarrollo realizado</small>
                  <h4>Objetivo de negocio</h4>
                  <p>{job.goal}</p>
                  <h5>Qué hice</h5>
                  <p>{job.work}</p>
               </div>
               <Scene job={job} />
               <footer><small>0{jobs.length - index} / 0{jobs.length}</small> ↓ &nbsp;
                  {next ? "Siguiente · " + next.company : secondary ? "Seguí a Potenciales" : "Siguiente · Redes y soporte desde 2015"}
               </footer>
            </div>
         </article>
         {visible && header && createPortal(<button type="button" role="switch" className="career-speed" aria-checked={fast}
            aria-label="Scroll rápido entre experiencias" onClick={() => changeSpeed(!fast)}
            title={fast ? "Volver al scroll normal" : "Saltar varias experiencias al girar rápido"}>
            <Mouse aria-hidden="true" />
            <span aria-hidden="true" />
         </button>, header)}
         <div className="bg-actions career-actions">
            <ProjectsLink onClick={() => changeSpeed(true)}>Saltar a proyectos</ProjectsLink>
         </div>
      </div>
      {journey.map(({ job }) => <div key={job.company} className="career-slot" aria-hidden="true" />)}
   </section>;
}
