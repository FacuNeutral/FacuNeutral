export default {
   id: "red-de-agua",
   title: "Red de Agua",
   description: "Gestión de fugas en una red de agua, desde la detección hasta la reparación.",
   summary: "Un mapa ayuda al equipo de mantenimiento a localizar caídas de presión, asignar reparaciones a las cuadrillas y comprobar con nuevas lecturas que se recuperó el caudal.",
   keywords: "app agua infraestructura sensores cuadrillas mantenimiento",
   focus: ["integratedSolution"],
   landscapeId: "riego-vivo",
   demoSteps: ["El sensor registra una caída de presión y el mapa señala el tramo afectado.", "El equipo abre una orden y la cuadrilla registra la reparación en ese tramo.", "Las nuevas lecturas confirman que el caudal volvió a su nivel habitual."],
   sectionTitles: { business: "Gestión de fugas", architecture: "Sensores y órdenes de trabajo", simulation: "De la alerta a la reparación" },
   sectionDescriptions: {
      business: "El equipo operativo prioriza las fugas según el caudal perdido y el área afectada.",
      architecture: "Las lecturas de presión y caudal alimentan un mapa que vincula cada alerta con una orden de trabajo.",
      simulation: "Una caída de presión genera una alerta. La cuadrilla registra la reparación y el equipo verifica que el caudal volvió a su nivel habitual.",
   },
} as const;
