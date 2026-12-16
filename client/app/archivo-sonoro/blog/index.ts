export default {
   id: "archivo-sonoro", title: "Archivo Sonoro", description: "Colección de paisajes sonoros con etiquetado automático.", keywords: "app audio IA ML catálogo",
   summary: "La colección permite explorar sonidos de plazas y otros espacios públicos por fecha, ubicación y etiquetas como «lluvia».",
   focus: ["technical"],
   demoSteps: ["Una persona busca «lluvia» en el archivo.", "El catálogo reúne las grabaciones con esa etiqueta y muestra la plaza y la fecha de cada una.", "La persona ordena los resultados por fecha y elige una grabación."],
   sectionTitles: { business: "Origen del archivo", architecture: "Procesamiento de audio", simulation: "Exploración del archivo" },
   sectionDescriptions: { business: "Preserva grabaciones de espacios públicos que cambian con el tiempo.", architecture: "El sistema propone etiquetas a partir del audio y guarda la ubicación y fecha de cada grabación.", simulation: "Una consulta por «lluvia» reúne grabaciones de distintas plazas y permite escucharlas en orden cronológico." },
} as const;
