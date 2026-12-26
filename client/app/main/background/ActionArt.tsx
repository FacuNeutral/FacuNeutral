import { useEffect, useRef } from "react";

function drawHeart(ctx: CanvasRenderingContext2D) {
   const shade = ctx.createRadialGradient(27, 25, 2, 40, 18, 76);
   shade.addColorStop(0, "#eee");
   shade.addColorStop(.45, "#999");
   shade.addColorStop(.72, "#444");
   shade.addColorStop(1, "#080808");
   ctx.fillStyle = shade;
   ctx.fill(new Path2D("M50 96C42 86 1 60 1 33C1 3 35 -4 50 21C65 -4 99 3 99 33C99 60 58 86 50 96"));
}

function drawLaptop(ctx: CanvasRenderingContext2D) {
   ctx.fillStyle = "#111";
   ctx.beginPath();
   ctx.roundRect(10, 3, 80, 58, 5);
   ctx.fill();
   const screen = ctx.createLinearGradient(18, 8, 77, 54);
   screen.addColorStop(0, "#fff");
   screen.addColorStop(1, "#bbb");
   ctx.fillStyle = screen;
   ctx.fillRect(15, 9, 70, 45);

   ctx.translate(0, 56);
   ctx.scale(1, .43);
   ctx.fillStyle = "#111";
   ctx.fill(new Path2D("M9 5H91L100 90L97 96H3L0 90Z"));
   const deck = ctx.createLinearGradient(20, 6, 65, 90);
   deck.addColorStop(0, "#eee");
   deck.addColorStop(1, "#969696");
   ctx.fillStyle = deck;
   ctx.fill(new Path2D("M10 7H90L99 89H1Z"));
   ctx.fillStyle = "#222";
   for (let row = 0; row < 4; row++) {
      for (let key = 0; key < 10; key++) {
         ctx.fillRect(13 + key * 7.6 + (key - 4.5) * row * .24, 12 + row * 10, 5.5, 7);
      }
   }
   ctx.fillRect(9, 52, 20, 7);
   ctx.fillRect(32, 52, 36, 7);
   ctx.fillRect(71, 52, 20, 7);
   ctx.strokeStyle = "#444";
   ctx.lineWidth = 2.5;
   ctx.strokeRect(35, 64, 30, 20);
}

// Sample once per character. Only the finished print moves during animation.
function print(canvas: HTMLCanvasElement, draw: (ctx: CanvasRenderingContext2D) => void) {
   const grid = document.createElement("canvas");
   grid.width = grid.height = 42;
   const source = grid.getContext("2d")!;
   source.scale(grid.width / 100, grid.height / 100);
   draw(source);
   const pixels = source.getImageData(0, 0, grid.width, grid.height).data;
   const ctx = canvas.getContext("2d")!;
   ctx.clearRect(0, 0, canvas.width, canvas.height);
   ctx.fillStyle = "#071312";
   ctx.font = "bold 14px monospace";
   ctx.textAlign = "center";
   const tones = ":+*#%@@";
   for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 80) continue;
      const light = (pixels[i] + 2 * pixels[i + 1] + pixels[i + 2]) / 1020;
      const density = Math.min(1, (1 - light) * 1.25);
      ctx.globalAlpha = (.42 + density * .58) * pixels[i + 3] / 255;
      ctx.fillText(tones[Math.round(density * 6)], (i / 4 % grid.width) * 10 + 5, Math.floor(i / 4 / grid.width) * 10 + 9);
   }
}

const artwork = {
   potential: { draw: drawHeart, className: "bg-heart" },
   projects: { draw: drawLaptop, className: "bg-laptop" },
};

export default function ActionArt({ kind }: { kind: keyof typeof artwork }) {
   const main = useRef<HTMLCanvasElement>(null);
   useEffect(() => {
      print(main.current!, artwork[kind].draw);
   }, [kind]);
   return <div className="bg-action-art" aria-hidden="true">
      <canvas ref={main} className={artwork[kind].className} width="420" height="420" />
   </div>;
}
