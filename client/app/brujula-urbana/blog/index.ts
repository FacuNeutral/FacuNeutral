export default {
   id: "brujula-urbana", title: "Brújula Urbana", description: "Mapas de accesibilidad y recorridos a pie por la ciudad.", keywords: "app mapas movilidad turismo",
   summary: "El mapa muestra pendientes, rampas y obstáculos de cada trayecto para que las personas puedan elegir cómo llegar antes de salir.",
   focus: ["productDesign"],
   demoSteps: ["Una persona busca la biblioteca en el mapa.", "El trayecto más corto incluye una escalera. El mapa ofrece un recorrido alternativo por una rampa.", "La persona selecciona el recorrido accesible y consulta las indicaciones."],
   sectionTitles: { business: "Propuesta de movilidad", architecture: "Cómo se construye el mapa", simulation: "Recorrido accesible" },
   sectionDescriptions: { business: "Ayuda a planificar caminatas según la pendiente, el estado de las veredas y la presencia de rampas.", architecture: "Combina datos abiertos de la ciudad con reportes vecinales geolocalizados.", simulation: "Al buscar una biblioteca, la aplicación compara el camino más corto con uno que evita escaleras." },
} as const;
