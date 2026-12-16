import { BookOpen } from "lucide-react";
import { useAutomaticGuide } from "@/iagro/use-cases/dashboard/data/automaticGuide";

export default function AutomaticGuideButton() {
   const { enabled, toggle } = useAutomaticGuide();
   return <button type="button" data-tour-toggle title={enabled ? "Desactivar guía automática" : "Activar guía automática"}
      aria-label="Guía automática" aria-pressed={enabled} onClick={toggle}>
      <BookOpen size={18} aria-hidden="true">
         {!enabled && <path d="M3 3 21 21" />}
      </BookOpen>
   </button>;
}
