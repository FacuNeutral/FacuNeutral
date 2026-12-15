import { useEffect, useId, useRef } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dashboard } from "../config/dashboard";
import { formatHistoryTime, formatReading, readingHistory, type DashboardReading } from "../data/dashboardSnapshot";

import LiveValue from "./LiveValue";

const axisFormat = new Intl.NumberFormat(dashboard.initial.locale, { maximumFractionDigits: 3 });

interface ReadingHistoryProps {
   reading: DashboardReading;
   minute: number;
   hours?: number;
   baseline?: number[];
   comparison?: DashboardReading;
   reveal?: boolean;
}

export default function ReadingHistory({ reading, minute, hours = dashboard.initial.historyHours, baseline, comparison, reveal = false }: ReadingHistoryProps) {
   const container = useRef<HTMLDivElement>(null);
   const gradient = useId();
   const metric = reading.id;
   useEffect(() => {
      if (reveal) container.current?.scrollIntoView({ block: "nearest" });
   }, [metric, reveal]);
   const comparisonData = comparison ? readingHistory(comparison, minute, hours) : [];
   const data = readingHistory(reading, minute, hours, baseline).map((point, index) => ({ ...point, comparison: comparisonData[index]?.value }));
   const discrete = metric === "birds" || metric === "online";
   return <div className="farm-history" ref={container}>
      <div className="farm-history-heading"><strong>{reading.silo?.name ?? reading.label}</strong><span>{hours >= 168 ? `Últimos ${hours / 24} días` : `Últimas ${hours} h`} · {reading.unit}</span></div>
      {comparison && <div className="farm-history-legend"><span>{reading.label} ({reading.unit})</span><span>{comparison.label} ({comparison.unit})</span></div>}
      <ResponsiveContainer width="100%" height={180}>
         <ComposedChart data={data} margin={{ top: 12, right: comparison ? 0 : 16, bottom: 4, left: 0 }}>
            <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--farm-accent)" stopOpacity=".36" /><stop offset="1" stopColor="var(--farm-accent)" stopOpacity=".015" /></linearGradient></defs>
            <CartesianGrid vertical={false} stroke="var(--farm-line)" strokeDasharray="3 4" />
            <XAxis type="number" dataKey="minute" domain={["dataMin", "dataMax"]} ticks={[data[0].minute, (data[0].minute + minute) / 2, minute]}
               tickFormatter={formatHistoryTime} tick={{ fill: "var(--farm-muted)", fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis yAxisId="reading" width={38} domain={["auto", "auto"]} tickCount={4} tickFormatter={value => axisFormat.format(value)}
               tick={{ fill: "var(--farm-muted)", fontSize: 10 }} axisLine={false} tickLine={false} />
            {comparison && <YAxis yAxisId="comparison" orientation="right" width={26} domain={[0, 100]} ticks={[0, 50, 100]} tick={{ fill: "var(--farm-muted)", fontSize: 10 }} axisLine={false} tickLine={false} />}
            <Tooltip labelFormatter={value => formatHistoryTime(Number(value))}
               formatter={(value, name) => [`${formatReading(Number(value))} ${name === comparison?.label ? comparison?.unit : reading.unit}`, name]}
               contentStyle={{ background: "var(--farm-raised)", borderColor: "var(--farm-line)", color: "var(--farm-text)" }} />
            {reading.threshold !== undefined && <ReferenceLine yAxisId="reading" y={reading.threshold} stroke="var(--farm-warning)" strokeDasharray="4 4" ifOverflow="extendDomain" />}
            <Area yAxisId="reading" dataKey="value" name={reading.label} stroke="var(--farm-accent)" strokeWidth={2} dot={{ r: 2.5 }}
               fill={`url(#${gradient})`} baseValue="dataMin" type={discrete ? "stepAfter" : "monotone"} isAnimationActive="auto" animationDuration={dashboard.appearance.dataMotionMs} />
            {comparison && <Line yAxisId="comparison" dataKey="comparison" name={comparison.label} stroke="var(--farm-cool)" strokeWidth={1.5} dot={false} type="monotone" isAnimationActive="auto" animationDuration={dashboard.appearance.dataMotionMs} />}
         </ComposedChart>
      </ResponsiveContainer>
      <p>Primera lectura <LiveValue key={metric + "-first"} value={data[0].value} /> · Última lectura <LiveValue key={metric} value={reading.value} /> {reading.unit}</p>
   </div>;
}
