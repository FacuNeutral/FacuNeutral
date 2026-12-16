export default {
   id: "turno-claro", title: "Turno Claro", description: "Gestión de turnos y recordatorios para espacios compartidos.", keywords: "app calendario agenda reservas",
   summary: "Un calendario compartido muestra cuándo se puede reservar una sala o un equipo y libera el horario cuando alguien cancela su turno.",
   focus: ["productDesign"],
   demoSteps: ["Una persona abre la reserva de una sala en el calendario común.", "Al cancelar el turno, el servicio sincroniza la disponibilidad de la sala.", "El horario aparece libre y otra persona del equipo puede reservarlo."],
   sectionTitles: { business: "Propuesta de servicio", architecture: "Integración con calendarios", simulation: "Demostración de uso" },
   sectionDescriptions: { business: "Permite reservar salas y equipos desde un calendario común.", architecture: "El servicio valida la disponibilidad antes de confirmar y sincronizar una reserva.", simulation: "Una persona cancela su turno y el horario vuelve a quedar disponible para el equipo." },
} as const;
