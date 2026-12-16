import { Link } from "react-router-dom";
import { Play } from "lucide-react";
import farmPreview from "../use-cases/assets/images/app-preview-farm.png";
import { SIMULATION } from "../project";

export default function DemoPreview({ demoLink }: { demoLink: string }) {
   return <div className="portfolio-demo-preview">
      <div className="portfolio-demo-preview-art">
         <img src={farmPreview} alt="Vista de la granja de Iagro en el simulador" loading="lazy" />
      </div>
      <div className="portfolio-demo-preview-copy portfolio-article-header">
         <h2 id="simulation-title">{SIMULATION.title}</h2>
         <p>Así se ve la granja donde podés recorrer los escenarios de clima, detección y suministros.</p>
         <Link className="portfolio-gallery-action portfolio-hero-action" to={demoLink}>
            <Play size={18} aria-hidden="true" /> Ver demostración
         </Link>
      </div>
   </div>;
}
