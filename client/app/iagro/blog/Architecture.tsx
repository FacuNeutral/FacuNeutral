const architecture = [
   ["App", "Consulta el estado de la granja y muestra las lecturas, alertas y resultados."],
   ["Servidor", "Recibe la solicitud de la app y coordina las consultas y el procesamiento que hacen falta."],
   ["Microservicios de ML", "El servidor les deriva las tareas que requieren inferencia, como una predicción o una detección."],
   ["Firebase", "Aporta los datos persistidos que consulta o actualiza el sistema durante el flujo."],
];

export default function Architecture() {
   return <div className="portfolio-article-body">
      {architecture.map(([title, description]) =>
         <section key={title}><h3>{title}</h3><p>{description}</p></section>
      )}
      <section>
         <h3>Flujo de una solicitud</h3>
         <ol>
            <li>La app solicita el estado de un recurso o un análisis.</li>
            <li>El servidor consulta Firebase cuando necesita lecturas guardadas y llama al microservicio de ML cuando la solicitud requiere inferencia.</li>
            <li>El servidor responde a la app, que muestra el estado o el resultado del análisis.</li>
         </ol>
      </section>
   </div>;
}
