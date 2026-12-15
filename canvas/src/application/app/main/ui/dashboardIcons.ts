import { Activity, Bird, CloudRain, Droplet, Droplets, Egg, Fan, FlaskConical, Gauge, Radio, Thermometer, Wheat, Wind } from "lucide-react";

export const metricIcons = {
   online: Radio, signal: Activity, latency: Gauge, water: Droplet, corn: Wheat,
   temperature: Thermometer, humidity: Droplets, wind: Wind, gusts: Wind, rain: CloudRain,
   feelsLike: Thermometer, indoorTemperature: Thermometer, indoorHumidity: Droplets, indoorFeelsLike: Thermometer,
   ammonia: FlaskConical, particles: Activity, oxygen: Wind, carbonDioxide: CloudRain, carbonMonoxide: Gauge,
   birds: Bird, waterUse: Droplet, feedUse: Wheat, eggs: Egg,
};

export const scenarioIcons = { system: Radio, supplies: Droplet, storm: CloudRain, "air-quality": Fan, entities: Bird };
