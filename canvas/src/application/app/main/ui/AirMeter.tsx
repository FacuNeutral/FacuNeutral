import type { CSSProperties } from "react";

export default function AirMeter({ level, tone = "risk" }: { level: number; tone?: "risk" | "context" }) {
   const position = Math.max(4, Math.min(96, level));
   const drift = Math.min(0.65, position * 0.01);
   return <span className="farm-air-meter" data-tone={tone} aria-hidden="true"
      style={{ "--air-level": `${position}%`, "--air-drift": `${drift}%` } as CSSProperties}>
      <span className="farm-air-meter-reference" />
      <span className="farm-air-meter-position">
         <span className="farm-air-meter-drift"><span className="farm-air-meter-needle" /></span>
      </span>
   </span>;
}
