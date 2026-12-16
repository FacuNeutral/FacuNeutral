export default {
   id: "riego-vivo", title: "Riego Vivo", description: "Planificación de riego según humedad del suelo y clima.", keywords: "app IoT sensores agricultura",
   summary: "Un calendario permite ajustar el riego de cada sector con las mediciones de humedad y el pronóstico, y revisar el cambio antes de aplicarlo.",
   focus: ["technical"],
   demoSteps: ["El calendario muestra un riego programado para la tarde.", "El planificador revisa la humedad del suelo y detecta lluvia en el pronóstico.", "La persona encargada acepta la sugerencia de posponer el riego y ve el cambio en el calendario."],
   sectionTitles: { business: "Propuesta de ahorro de agua", architecture: "Red de sensores", simulation: "Programación del riego" },
   sectionDescriptions: { business: "Ayuda a pequeños productores a regar según el estado del suelo y el pronóstico.", architecture: "Las sondas de cada sector envían lecturas de humedad a una estación central.", simulation: "Al pronosticarse lluvia, el planificador propone posponer el riego de la tarde." },
} as const;
