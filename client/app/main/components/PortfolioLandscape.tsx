import { useEffect, useId, useRef } from "react";

const landscapes = {
   "poultry-track": {
      sky: ["#082a32", "#d19b66"], light: "#ffe0a3",
      far: ["#47746e", "M0 410Q200 250 460 369T925 317T1440 312V900H0Z"],
      middle: ["#2d6251", "M0 492Q210 365 435 469T880 440T1440 391V900H0Z"],
      near: ["#153d31", "M0 580Q232 532 427 612T935 571T1440 532V900H0Z"],
   },
   "brujula-urbana": {
      sky: ["#0c2b48", "#c19d84"], light: "#ffe2b1",
      far: ["#597d98", "M0 426L172 249 279 359 485 121 727 392 904 240 1078 391 1260 214 1440 369V900H0Z"],
      middle: ["#355772", "M0 421L160 313 320 454 608 329 810 496 1104 360 1440 492V900H0Z"],
      near: ["#1b3543", "M0 573Q264 456 472 608T917 551T1440 539V900H0Z"],
   },
   "mercado-circular": {
      sky: ["#0b2923", "#a0ac70"], light: "#f3dc9a",
      far: ["#5c7963", "M0 280Q242 237 469 378T879 333T1440 293V900H0Z"],
      middle: ["#345f51", "M0 443Q255 364 458 492T848 442T1440 421V900H0Z"],
      near: ["#153a30", "M0 541Q256 466 499 650Q707 744 875 611Q1110 477 1440 499V900H0Z"],
   },
   "bitacora-solar": {
      sky: ["#3c2242", "#e59a71"], light: "#ffe095",
      far: ["#a36b69", "M0 448Q190 293 461 382T917 365T1440 363V900H0Z"],
      middle: ["#9a5c57", "M0 509Q231 378 480 494Q760 586 980 444T1440 439V900H0Z"],
      near: ["#5d3c48", "M0 543Q207 482 514 613T1041 552T1440 505V900H0Z"],
   },
   "riego-vivo": {
      sky: ["#083947", "#9fb995"], light: "#f9e6af",
      far: ["#678d79", "M0 459L258 310 403 404 642 293 883 425 1109 261 1440 383V900H0Z"],
      middle: ["#3f7861", "M0 483Q201 396 462 515T951 469T1440 379V900H0Z"],
      near: ["#1e5144", "M0 553Q236 472 436 577T903 568T1440 512V900H0Z"],
   },
   "archivo-sonoro": {
      sky: ["#151a43", "#776b93"], light: "#f4e9c6",
      far: ["#656c92", "M0 413L154 333 270 374 436 221 635 395 763 278 947 352 1177 227 1440 398V900H0Z"],
      middle: ["#485d7c", "M0 491Q263 381 482 487T866 451T1440 460V900H0Z"],
      near: ["#233a5d", "M0 544Q323 495 600 516T1118 504Q1280 498 1440 528V900H0Z"],
   },
   "turno-claro": {
      sky: ["#19314c", "#d6a797"], light: "#ffe5ba",
      far: ["#8d809b", "M0 452Q294 332 534 404T918 350Q1050 233 1163 263L1440 364V900H0Z"],
      middle: ["#616a8a", "M0 508Q340 380 647 490Q931 515 1045 337Q1214 334 1440 391V900H0Z"],
      near: ["#345270", "M0 551Q250 496 485 548T923 543Q1127 506 1440 548V900H0Z"],
   },
} as const;

function TerrainDetails({ id }: { id: string }) {
   switch (id) {
      case "poultry-track":
         return <>
            <path d="M0 727Q299 558 706 706T1440 663M0 776Q330 607 641 755T1440 711M0 827Q301 660 614 800T1440 771"
               fill="none" stroke="#559268" strokeWidth="3" opacity=".55" />
            <path d="M1006 529L1075 480L1153 528V603H1006Z" fill="#be8156" />
            <path d="M992 531L1074 474L1168 531" fill="none" stroke="#e3ae7a" strokeWidth="9" strokeLinejoin="round" />
            <path d="M1054 603V548H1098V603Z" fill="#59392b" />
            <path d="M1177 540V580M1207 535V575M1237 530V570M1168 557L1244 543M1168 570L1244 556"
               stroke="#a6ac7d" strokeWidth="4" strokeLinecap="round" />
         </>;
      case "brujula-urbana":
         return <path d="M1115 555C1065 595 1234 618 1110 669S757 763 893 900" fill="none"
            stroke="#bda284" strokeWidth="12" strokeLinecap="round" opacity=".65" />;
      case "mercado-circular":
         return <g fill="#6ea585">
            {[{ x: 985, y: 527, scale: 1 }, { x: 1070, y: 539, scale: 1.25 }, { x: 1280, y: 460, scale: .9 },
               { x: 1348, y: 477, scale: 1.3 }, { x: 151, y: 569, scale: 1.45 }, { x: 230, y: 570, scale: .9 }].map(({ x, y, scale }) =>
               <path key={x} transform={`translate(${x} ${y}) scale(${scale})`}
                  d="M0-102L-31-54H-20L-39-19H-25L-48 10H-5V30H5V10H48L25-19H39L20-54H31Z" />)}
         </g>;
      case "bitacora-solar":
         return <path d="M26 718Q270 580 525 740T1043 737Q1245 655 1440 659M61 796Q288 646 513 799T1032 805Q1242 734 1412 736"
            fill="none" stroke="#cf856a" strokeWidth="3" opacity=".65" />;
      case "riego-vivo":
         return <path d="M1150 500C731 570 1208 601 832 698C650 754 605 813 678 900H997C845 809 887 762 1047 704C1386 580 1025 574 1190 504Z"
            fill="#78bbc2" opacity=".67" />;
      case "archivo-sonoro":
      case "turno-claro":
         return <g className="portfolio-landscape-ripples" fill="none" stroke="#d7e0ee" strokeWidth="3" strokeLinecap="round" opacity=".34">
            <path d="M945 570H1160M1067 592H1234M889 630H1139M1024 658H1302M894 689H1073M921 731H1308M1030 789H1370M1149 846H1360" />
         </g>;
   }
}

export default function PortfolioLandscape({ id }: { id: string }) {
   const theme = landscapes[id as keyof typeof landscapes] ?? landscapes["poultry-track"];
   const skyId = useId();
   const glowId = useId();
   const backdrop = useRef<HTMLDivElement>(null);

   useEffect(() => {
      const landscape = backdrop.current;
      const region = landscape?.parentElement;
      if (!landscape || !region) return;

      const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
      const layers = Array.from(landscape.querySelectorAll<SVGSVGElement>("[data-parallax-depth]"), element => ({
         element,
         depth: Number(element.dataset.parallaxDepth),
      }));
      let frame = 0;
      let previousTime = 0;
      let pointer: { x: number; y: number } | undefined;
      let targetX = 0;
      let targetY = 0;
      let x = 0;
      let y = 0;

      const animate = (time: number) => {
         if (pointer) {
            const bounds = region.getBoundingClientRect();
            targetX = Math.min(1, Math.max(0, (pointer.x - bounds.left) / Math.max(1, bounds.width))) * 52 - 26;
            targetY = Math.min(1, Math.max(0, (pointer.y - bounds.top) / Math.max(1, bounds.height))) * 34 - 17;
            pointer = undefined;
         }

         // Keep following the newest target without restarting the easing.
         const elapsed = Math.max(0, Math.min(time - previousTime, 32));
         const blend = 1 - Math.exp(-elapsed / 115);
         previousTime = time;
         x += (targetX - x) * blend;
         y += (targetY - y) * blend;
         const settled = Math.max(Math.abs(targetX - x), Math.abs(targetY - y)) < .06;
         if (settled) {
            x = targetX;
            y = targetY;
         }
         for (const { element, depth } of layers) {
            element.style.transform = `translate3d(${x * depth}px, ${y * depth}px, 0)`;
         }
         frame = settled ? 0 : requestAnimationFrame(animate);
      };

      const schedule = () => {
         if (frame || reducedMotion.matches) return;
         previousTime = performance.now();
         frame = requestAnimationFrame(animate);
      };
      const move = (event: PointerEvent) => {
         if (event.pointerType !== "mouse" || reducedMotion.matches) return;
         pointer = { x: event.clientX, y: event.clientY };
         schedule();
      };
      const leave = () => {
         pointer = undefined;
         targetX = 0;
         targetY = 0;
         schedule();
      };
      const reset = () => {
         cancelAnimationFrame(frame);
         frame = 0;
         pointer = undefined;
         targetX = targetY = x = y = 0;
         for (const { element } of layers) element.style.removeProperty("transform");
      };

      region.addEventListener("pointermove", move, { passive: true });
      region.addEventListener("pointerleave", leave);
      reducedMotion.addEventListener("change", reset);
      return () => {
         region.removeEventListener("pointermove", move);
         region.removeEventListener("pointerleave", leave);
         reducedMotion.removeEventListener("change", reset);
         reset();
      };
   }, []);

   return <div ref={backdrop} className="portfolio-landscape" aria-hidden="true">
      <svg className="portfolio-landscape-sky" data-parallax-depth=".2" viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMid slice">
         <defs>
            <linearGradient id={skyId} x2=".25" y2="1">
               <stop stopColor={theme.sky[0]} /><stop offset="1" stopColor={theme.sky[1]} />
            </linearGradient>
            <radialGradient id={glowId}>
               <stop stopColor={theme.light} stopOpacity=".5" /><stop offset="1" stopColor={theme.light} stopOpacity="0" />
            </radialGradient>
         </defs>
         <path d="M0 0H1440V900H0Z" fill={`url(#${skyId})`} />
         <g className="portfolio-landscape-light">
            <circle cx="1101" cy="248" r="206" fill={`url(#${glowId})`} />
            <circle cx="1101" cy="248" r="65" fill={theme.light} />
            {id === "archivo-sonoro" && <circle cx="1129" cy="225" r="57" fill={theme.sky[0]} />}
         </g>
         <g className="portfolio-landscape-clouds" fill="none" stroke={theme.light} strokeLinecap="round">
            <path d="M170 170H414M246 187H555M641 229H887M847 265H1024M1180 303H1344" opacity=".25" strokeWidth="3" />
            <path d="M141 160H288M512 174H661M751 217H804M1151 289H1260" opacity=".5" />
         </g>
      </svg>
      <svg className="portfolio-landscape-distance" data-parallax-depth=".55" viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMid slice">
         <path d={theme.far[1]} fill={theme.far[0]} />
         {id === "brujula-urbana" && <path d="M485 121L558 203L510 191L482 214L467 182L430 193Z" fill="#c7d9df" />}
         <path d={theme.middle[1]} fill={theme.middle[0]} />
      </svg>
      <svg className="portfolio-landscape-near" data-parallax-depth="1" viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMid slice">
         <path d={theme.near[1]} fill={theme.near[0]} />
         <TerrainDetails id={id} />
      </svg>
   </div>;
}
