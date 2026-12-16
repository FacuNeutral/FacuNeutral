import { useState, type CSSProperties } from "react";
import type { PortraitWeatherEvent } from "./portraitWeatherEvents";
import "./portrait-weather.css";

// Distinct open sweeps and curls, authored in the shared foreground coordinates.
const windPaths = [
  "M-18 40 C18 20 37 66 66 47 C89 31 64 15 59 32 C54 49 94 51 129 26 S178 14 202 23",
  "M-20 116 C15 93 35 101 47 115 C61 132 86 123 83 109 C79 91 58 103 72 115 C93 134 143 81 201 97",
  "M-22 172 C16 151 43 178 69 163 S104 142 139 152 S176 181 202 157",
  "M-18 79 C18 85 27 57 46 64 C67 72 39 94 35 77 C31 61 69 53 108 70 S164 91 201 62",
  "M-15 201 C18 172 43 193 77 180 C115 165 102 144 90 157 C78 172 131 183 161 166 L201 146",
];

const softWindPaths = [
  "M8 55 C25 43 42 63 57 53 C70 44 58 35 54 44 C50 54 73 57 91 48",
  "M76 151 C94 139 110 157 124 147 C136 138 125 130 121 139 C117 149 140 152 158 141",
];

const softLeafColors = [
  { fill: "#97b65f", vein: "#5e6e39" },
  { fill: "#d5a356", vein: "#8a6335" },
  { fill: "#99633e", vein: "#63422e" },
  { fill: "#e5c34e", vein: "#9b7c2e" },
  { fill: "#bd5345", vein: "#7b352e" },
];

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);
function leafTrajectory(): CSSProperties {
  const height = randomBetween(15, 195);
  return {
    "--leaf-start-y": `${height}px`,
    "--leaf-mid-y": `${height + randomBetween(-38, 38)}px`,
    "--leaf-end-y": `${height + randomBetween(-55, 55)}px`,
    "--leaf-mid-x": `${randomBetween(65, 135)}px`,
    "--leaf-turn": `${randomBetween(-150, 150)}deg`,
    "--leaf-size": randomBetween(.65, 1.15),
  } as CSSProperties;
}

function WindLeaf({ index, gentle = false }: { index: number; gentle?: boolean }) {
  const color = gentle ? softLeafColors[index % softLeafColors.length]
    : { fill: index % 2 ? "#d5a356" : "#97b65f", vein: "#5e6e39" };
  const [timing] = useState(() => ({
    animationDuration: `${randomBetween(7, 12) * (gentle ? 2 : 1)}s`,
    animationDelay: `${-randomBetween(0, gentle ? 24 : 12)}s`,
  }));
  const [trajectory, setTrajectory] = useState(leafTrajectory);
  return <g className="portrait-weather-leaf" style={{ ...timing, ...trajectory }}
    onAnimationIteration={() => setTrajectory(leafTrajectory())}>
    <g style={{ transform: "rotate(var(--leaf-turn)) scale(var(--leaf-size))" }}>
      <path d="M-5 0Q0-9 8-4Q8 4-5 0Z" fill={color.fill} />
      <path d="m-6 1 11-4" stroke={color.vein} strokeWidth=".65" />
    </g>
  </g>;
}

/** Transparent foreground; the caller owns the event independently of portrait frames. */
export default function PortraitWeather({ event, paused = false }: { event: PortraitWeatherEvent; paused?: boolean }) {
  if (event === "none") return null;
  const gentle = event === "wind-soft";
  const timing = (index: number, duration: number): CSSProperties => ({
    animationDuration: `${duration}s`, animationDelay: `${-index * .317}s`,
  });
  return <span className="portrait-weather" data-event={event} data-paused={paused} aria-hidden="true">
    <svg viewBox="0 0 180 210" fill="none" preserveAspectRatio="none">
      {(event === "rain" || event === "hail") && Array.from({ length: 24 }, (_, i) =>
        <path className="portrait-weather-rain" key={`rain-${i}`} d={`M${(i * 47) % 194 - 5} -25l-5 17`} style={timing(i, .78 + i % 4 * .12)} />)}
      {event === "hail" && Array.from({ length: 10 }, (_, i) =>
        <g className="portrait-weather-hail" key={`hail-${i}`} style={timing(i, 1.25 + i % 3 * .18)}><circle cx={12 + i * 17} cy="-12" r={1.6 + i % 3 * .35} /><path d={`m${10 + i * 17} -13 2-1`} /></g>)}
      {(event === "wind" || gentle) && <>
        {(gentle ? softWindPaths : windPaths).map((d, i) => <g key={d} style={{ "--gust-duration": `${gentle ? 10 + i * 1.4 : 4.6 + i * .43}s`, "--gust-delay": `${-i * (gentle ? 5.2 : 1.37)}s` } as CSSProperties}>
          <path className="portrait-weather-gust portrait-weather-gust-trail" d={d} pathLength="1" />
          <path className="portrait-weather-gust portrait-weather-gust-head" d={d} pathLength="1" />
        </g>)}
        {Array.from({ length: 5 }, (_, i) => <WindLeaf key={`${event}-${i}`} index={i} gentle={gentle} />)}
      </>}
      {(event === "straw" || event === "feathers") && Array.from({ length: 5 }, (_, i) => <g key={i} className="portrait-weather-straw" style={{
        "--straw-y": `${26 + i * 35}px`, "--straw-sway": `${i % 2 ? -14 : 13}px`,
        animationDuration: `${12 + i * 2}s`, animationDelay: `${-i * 3.1}s`,
      } as CSSProperties}>
        {event === "feathers" || i % 3 === 1 ? <path d="M-5 3 Q-2-5 6-5 Q3 0-5 3Z M-4 2 L4-4" fill="#fff9ed" stroke="#d6cbbb" strokeWidth=".55" />
          : i % 3 === 0 ? <path d="M-5 0 Q0-5 6-3 Q3 2-5 0Z" fill="#b7c78a" stroke="#879861" strokeWidth=".4" />
          : <path d="M-6 2 Q0-1 7-3 M-1 0 l-2-2 M2-1 l2 2" stroke="#d7b477" strokeWidth="1" strokeLinecap="round" />}
      </g>)}
    </svg>
  </span>;
}
