import type { MetricId } from "../config/dashboard";
import { airReadingLevel, type DashboardReading } from "./dashboardSnapshot";

const poultryGuide = "https://aviagen-na.aviagen.com/assets/Tech_Center/AA_Broiler/Aviagen-AA-Broiler-Handbook-EN.pdf";
const idlh = "https://www.cdc.gov/NIOSH/IDLH/";
const osha = "https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.134";
const dustReview = "https://pmc.ncbi.nlm.nih.gov/articles/PMC9941850/";

type AirReference = {
   low: string;
   normal: string;
   prolonged: string;
   acute: string;
   sources: [label: string, url: string][];
   limits?: { target: number; concern: number; reversed?: boolean };
};

export const airReferences: Partial<Record<MetricId, AirReference>> = {
   ammonia: {
      low: "Cerca de 0 ppm.",
      normal: "Menos de 10 ppm para pollos de engorde.",
      prolonged: "Por encima de 10 ppm puede dañar las vías respiratorias de las aves.",
      acute: "Desde 300 ppm en personas (NIOSH IDLH).",
      sources: [["Aviagen", poultryGuide], ["NIOSH", idlh]],
      limits: { target: 10, concern: 20 },
   },
   carbonDioxide: {
      low: "Alrededor de 400 ppm (0,04 % vol.) en aire exterior.",
      normal: "Menos de 3.000 ppm (0,30 % vol.) para pollos de engorde.",
      prolonged: "Por encima de 3.500 ppm (0,35 % vol.) aumenta el riesgo de ascitis en aves.",
      acute: "Desde 40.000 ppm (4 % vol.) en personas (NIOSH IDLH).",
      sources: [["Aviagen", poultryGuide], ["NIOSH", idlh]],
      limits: { target: 0.30, concern: 0.35 },
   },
   carbonMonoxide: {
      low: "Cerca de 0 ppm.",
      normal: "Menos de 10 ppm para pollos de engorde.",
      prolonged: "Por encima de 50 ppm puede afectar la salud de las aves.",
      acute: "Desde 1.200 ppm en personas (NIOSH IDLH).",
      sources: [["Aviagen", poultryGuide], ["NIOSH", idlh]],
      limits: { target: 10, concern: 50 },
   },
   oxygen: {
      low: "Por debajo de 19,5 % vol. hay deficiencia de oxígeno.",
      normal: "Alrededor de 21 % vol. en aire ambiente.",
      prolonged: "La deficiencia puede causar daño en minutos. El efecto depende de la concentración, el tiempo y el esfuerzo.",
      acute: "Por debajo de 19,5 % vol., OSHA considera la atmósfera peligrosa para la respiración de personas.",
      sources: [["OSHA", osha]],
      limits: { target: 20, concern: 19.5, reversed: true },
   },
   particles: {
      low: "Cuanto menor sea la concentración de polvo, mejor.",
      normal: "La barra compara la lectura con el historial del sensor.",
      prolonged: "El polvo puede dañar las vías respiratorias. El riesgo depende del tamaño, la composición y el tiempo de exposición.",
      acute: "Sin un umbral único para una medición de partículas sin clasificar.",
      sources: [["Aviagen", poultryGuide], ["EFSA", dustReview]],
   },
   airSpeed: {
      low: "Cerca de 0 m/s. La velocidad local por sí sola no indica cuánto aire se renueva.",
      normal: "En pollitos, menos de 0,15 m/s a su altura durante la crianza inicial.",
      prolonged: "Las corrientes pueden enfriar a los pollitos. Para aves mayores, la velocidad adecuada depende de la edad y la temperatura.",
      acute: "Sin un umbral único de velocidad. Importan la temperatura y el tiempo de exposición.",
      sources: [["Aviagen", poultryGuide]],
   },
};

export function airDetailMeter(reading: DashboardReading) {
   if (["indoorTemperature", "indoorHumidity", "humidity", "indoorFeelsLike"].includes(reading.id)) {
      return { level: airReadingLevel(reading).level, tone: "risk" } as const;
   }
   const limits = airReferences[reading.id]?.limits;
   if (limits) {
      const { target, concern, reversed } = limits;
      const value = reading.value;
      const level = reversed ? 33 + (target - value) * 34 / (target - concern)
         : value < target ? value * 33 / target : 33 + (value - target) * 34 / (concern - target);
      return { level, tone: "risk" } as const;
   }
   if (reading.id === "airSpeed") {
      return { level: reading.value * 33 / 0.15, tone: "context" } as const;
   }
   const high = Math.max(...reading.baseline, 1);
   return { level: reading.value * 67 / high, tone: "context" } as const;
}
