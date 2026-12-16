const business = [
   ["Punto de partida", "El proyecto parte de las tareas de todos los días en un gallinero: revisar las reservas de agua y alimento, observar el ambiente y detectar cambios a tiempo."],
   ["Problema", "Cuando las revisiones dependen de estar en el lugar, una reserva baja o un cambio en la calidad del aire puede pasar desapercibido entre controles."],
   ["Propuesta", "Iagro reúne lecturas de sensores y avisos en una app para que quien cuida la granja pueda revisar su estado y decidir cuándo intervenir."],
];

export default function Business() {
   return <div className="portfolio-article-body">
      {business.map(([title, description]) =>
         <section key={title}><h3>{title}</h3><p>{description}</p></section>
      )}
   </div>;
}
