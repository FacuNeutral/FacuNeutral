import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const pageSize = 4;

export default function ActivityList<T>({ items, label, target, initialItem = 0, children }: {
   items: T[];
   label: string;
   target?: string;
   initialItem?: number;
   children: (item: T) => ReactNode;
}) {
   const [index, setIndex] = useState(Math.floor(initialItem / pageSize));
   const pages = Math.ceil(items.length / pageSize);
   const page = Math.max(0, Math.min(index, pages - 1));
   const start = page * pageSize;
   const first = Math.max(0, Math.min(page - 1, pages - 3));
   return <>
      <ul className="farm-activity-list" aria-label={label} data-tour-target={target}>
         {items.slice(start, start + pageSize).map(children)}
      </ul>
      {pages > 1 && <nav className="farm-activity-pages" aria-label={`Páginas de ${label}`}>
         <button type="button" disabled={!page} aria-label="Página anterior" onClick={() => setIndex(page - 1)}><ChevronLeft size={18} /></button>
         {Array.from({ length: Math.min(3, pages) }, (_, offset) => {
            const number = first + offset;
            return <button type="button" key={number} aria-label={`Página ${number + 1} de ${pages}`}
               aria-current={page === number ? "page" : undefined} onClick={() => setIndex(number)}>{number + 1}</button>;
         })}
         <button type="button" disabled={page + 1 >= pages} aria-label="Página siguiente" onClick={() => setIndex(page + 1)}><ChevronRight size={18} /></button>
      </nav>}
   </>;
}
