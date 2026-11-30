import type { PortfolioSection } from "../data/portfolioProjects";
import { POULTRY_PROJECT } from "../data/portfolioProjects";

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

export default function PortfolioOverview({ section }: { section: PortfolioSection }) {
   const isBusiness = section.id === "business";
   const details = isBusiness ? business : architecture;
   return <article className="portfolio-overview">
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
