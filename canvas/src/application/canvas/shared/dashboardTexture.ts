import { CanvasTexture, SRGBColorSpace } from "three";

export function createDashboardTexture(compact: boolean) {
   const canvas = document.createElement("canvas");
   canvas.width = compact ? 320 : 640;
   canvas.height = compact ? 608 : 404;
   const ctx = canvas.getContext("2d")!;
   const { width, height } = canvas;
   const ink = "#ecf8f5", muted = "#a0b8b9", aqua = "#58e5cc";
   const padding = 20;
   const contentWidth = width - padding * 2;
   const box = (x: number, y: number, w: number, h: number, fill: string) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fillStyle = fill;
      ctx.fill();
   };
   const label = (value: string, x: number, y: number, size: number, color: string, bold = false) => {
      ctx.font = `${bold ? 700 : 500} ${size}px system-ui, sans-serif`;
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
   };

   ctx.fillStyle = "#080d11";
   ctx.fillRect(0, 0, width, height);
   box(padding, 18, 9, 26, aqua);
   label("Poultry Track", 39, 41, 30, ink, true);
   label("MONITOREO · SIMULACIÓN", padding, 68, 14, muted, true);

   const metrics = [
      ["Temperatura", "23,4 °C"],
      ["Humedad", "62 %"],
      ["Agua", "78 %"],
      ["Alimento", "64 %"],
   ];
   const columns = compact ? 2 : 4;
   const cardWidth = (contentWidth - (columns - 1) * 10) / columns;
   metrics.forEach(([name, value], index) => {
      const x = padding + index % columns * (cardWidth + 10);
      const y = 84 + Math.floor(index / columns) * 87;
      box(x, y, cardWidth, 77, "#152127");
      label(name, x + 10, y + 24, compact ? 17 : 16, muted);
      label(value, x + 10, y + 60, 29, aqua, true);
   });

   const chartY = compact ? 265 : 176;
   const chartHeight = compact ? 235 : 163;
   const chartLeft = padding + 14, chartRight = width - chartLeft;
   const plotTop = chartY + 51, plotBottom = chartY + chartHeight - 35;
   box(padding, chartY, contentWidth, chartHeight, "#111b22");
   label("Temperatura del corral", chartLeft, chartY + 29, 19, ink, true);
   for (const fraction of [0, .5, 1]) {
      const y = plotTop + (plotBottom - plotTop) * fraction;
      ctx.fillStyle = "#2a3b42";
      ctx.fillRect(chartLeft, y, chartRight - chartLeft, 1);
   }
   const readings = [.68, .55, .61, .34, .43, .23, .31, .15, .27];
   ctx.beginPath();
   readings.forEach((reading, index) => {
      const x = chartLeft + (chartRight - chartLeft) * index / (readings.length - 1);
      const y = plotTop + (plotBottom - plotTop) * reading;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
   });
   ctx.strokeStyle = aqua;
   ctx.lineWidth = compact ? 5 : 4;
   ctx.lineJoin = "round";
   ctx.stroke();
   label("06:00", chartLeft, plotBottom + 22, 13, muted);
   label("08:30", chartRight - 35, plotBottom + 22, 13, muted);

   const statusY = height - (compact ? 83 : 51);
   box(padding, statusY, contentWidth, compact ? 63 : 36, "#152127");
   box(padding + 12, statusY + 13, 10, 10, aqua);
   label("8 sensores en línea", padding + 32, statusY + 23, 16, ink, true);
   label("Sin alertas activas", compact ? padding + 32 : width - padding - 138, statusY + (compact ? 47 : 23), 15, muted);

   const texture = new CanvasTexture(canvas);
   texture.colorSpace = SRGBColorSpace;
   return texture;
}

