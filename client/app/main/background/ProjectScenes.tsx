import { Component, lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQuickRenderSettings } from "@/iagro/use-cases/canvas/state/quickRenderSettings";
import type { Preferences } from "./useLabPreferences";
import farmVideo from "./farm-preview.webm";
import farmPortrait from "./farm-portrait.webm";
import farmBinary from "./farm-binary.webm";
import workshop from "@/mercado-circular/resources/workshop.webm";

const LivePreview = lazy(() => import("./LivePreview"));

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
   state = { failed: false };
   static getDerivedStateFromError() { return { failed: true }; }
   render() { return this.state.failed ? null : this.props.children; }
}

type SceneProps = { mode: Preferences["cardMode"]; digitSize: number; showBinary: boolean };

function VideoLayer({ src, visible, playing, ambient }: {
   src: string; visible: boolean; playing: boolean; ambient: boolean;
}) {
   const ref = useRef<HTMLVideoElement>(null);
   const [started, setStarted] = useState(false);
   useEffect(() => {
      const video = ref.current;
      if (!playing || !visible) return;
      video.muted = true;
      void video.play().catch(() => setStarted(false));
      return () => video.pause();
   }, [playing, visible]);
   useEffect(() => {
      if (!playing || !ambient) return;
      const video = ref.current;
      const canvas = video.closest("a")?.querySelector<HTMLCanvasElement>(".bg-featured-fill canvas");
      const ctx = canvas && canvas.getContext("2d");
      const timer = ctx && window.setInterval(() => {
         if (video.readyState >= 2) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }, 125);
      return () => {
         if (timer) window.clearInterval(timer);
         if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      };
   }, [playing, ambient]);
   return <video ref={ref} src={src} muted loop playsInline preload="none" disablePictureInPicture
      data-visible={visible && started} onPlaying={() => setStarted(true)} onError={() => setStarted(false)} />;
}

function FarmRecording({ active, playing, binaryClip }: {
   active: boolean; playing: boolean; binaryClip: boolean;
}) {
   const host = useRef<HTMLDivElement>(null);
   const [portrait, setPortrait] = useState<boolean | null>(null);
   useEffect(() => {
      const observer = new ResizeObserver(([entry]) => {
         const { width, height } = entry.contentRect;
         setPortrait(width < height * .6);
      });
      observer.observe(host.current);
      return () => observer.disconnect();
   }, []);
   const color = portrait ? farmPortrait : farmVideo;
   return <div ref={host} className="bg-recording">
      <VideoLayer src={farmBinary} visible={binaryClip} playing={playing} ambient={false} />
      {portrait !== null && <VideoLayer key={color} src={color} visible={!binaryClip} playing={playing} ambient={active} />}
   </div>;
}

function Preview({ farm, mode, digitSize, showBinary }: SceneProps & { farm: boolean }) {
   const host = useRef<HTMLDivElement>(null);
   const enabled = useQuickRenderSettings(s => mode === "video" || s.sceneMode !== "off");
   const [active, setActive] = useState(false);
   const [playing, setPlaying] = useState(false);
   const [loaded, setLoaded] = useState(false);
   const [ready, setReady] = useState(false);
   const [reduce, setReduce] = useState(false);
   const lastActive = useRef(active);
   const blur = useRef<Animation | null>(null);

   useEffect(() => {
      if (reduce || !playing) blur.current?.cancel();
      if (lastActive.current === active) return;
      lastActive.current = active;
      const element = host.current;
      if (reduce || !playing || matchMedia("(hover: none)").matches) return;
      const { filter, transform } = getComputedStyle(element);
      blur.current?.cancel();
      blur.current = element.animate([
         { filter, transform },
         { filter: "blur(7px)", transform: "scale(1.08)", offset: .35 },
         { filter: "blur(0px)", transform: "scale(1)" },
      ], { duration: 420, easing: "ease-in-out" });
   }, [active, playing, reduce]);

   useEffect(() => {
      const link = host.current.closest("a");
      const touch = matchMedia("(hover: none)");
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      let visible = false;
      function update() {
         const play = visible && !document.hidden && enabled && !motion.matches;
         setPlaying(play);
         setReduce(motion.matches);
         setActive(touch.matches || link.matches(":hover, :focus-visible"));
         if (play) setLoaded(true);
      }
      const observer = new IntersectionObserver(([entry]) => {
         visible = entry.intersectionRatio >= .5;
         update();
      }, { threshold: [.5] });
      observer.observe(link);
      const events = ["pointerenter", "pointerleave", "focus", "blur"];
      events.forEach(name => link.addEventListener(name, update));
      document.addEventListener("visibilitychange", update);
      motion.addEventListener("change", update);
      touch.addEventListener("change", update);
      return () => {
         observer.disconnect();
         events.forEach(name => link.removeEventListener(name, update));
         document.removeEventListener("visibilitychange", update);
         motion.removeEventListener("change", update);
         touch.removeEventListener("change", update);
      };
   }, [enabled]);

   // The recorded binary loop uses 9px cells. Other sizes mask the full-color video.
   const binary = !active && showBinary;
   const custom = binary && (!farm || digitSize !== 9);
   return <div ref={host} className="bg-preview" data-market={!farm} data-active={active} data-binary={binary} data-custom={custom}
      style={{ "--digit-size": `${digitSize}px` } as CSSProperties} data-ready={enabled && ready && !reduce}>
      <PreviewBoundary>
         {!farm && loaded && !reduce && <div className="bg-recording">
            <VideoLayer src={workshop} visible playing={playing} ambient={active} />
         </div>}
         {farm && mode === "video" && loaded && !reduce &&
            <FarmRecording active={active} playing={playing} binaryClip={binary && !custom} />}
         {farm && mode === "render" && enabled && loaded && <Suspense fallback={null}>
            <LivePreview farm={farm} playing={playing} binary={binary} digitSize={digitSize} ready={() => setReady(true)} />
         </Suspense>}
      </PreviewBoundary>
   </div>;
}

export function FarmScene(props: SceneProps) { return <Preview farm {...props} />; }
export function MarketScene(props: SceneProps) { return <Preview farm={false} {...props} mode="video" />; }
