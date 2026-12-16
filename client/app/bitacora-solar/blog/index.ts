export default {
   id: "bitacora-solar", title: "Bitácora Solar", description: "Monitoreo de energía y alertas para instalaciones solares.", keywords: "app IoT sensores datos tablero",
   summary: "El tablero reúne la producción diaria y las lecturas del inversor para que el equipo pueda investigar una caída desde el momento en que aparece.",
   focus: ["technical"],
   demoSteps: ["El tablero avisa cuando las lecturas del inversor muestran una caída de producción.", "La persona a cargo abre el gráfico del día desde la alerta.", "Al consultar la serie de lecturas, identifica la hora en que comenzó la caída."],
   sectionTitles: { business: "Caso de monitoreo energético", architecture: "Arquitectura del sistema", simulation: "Demostración de alertas" },
   sectionDescriptions: { business: "Facilita el seguimiento diario de pequeñas instalaciones fotovoltaicas.", architecture: "Un receptor guarda las lecturas del inversor y calcula tendencias de generación.", simulation: "El tablero muestra una caída de producción y permite revisar a qué hora empezó." },
} as const;
