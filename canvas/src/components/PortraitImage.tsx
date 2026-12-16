import { useId, type CSSProperties } from "react";
import { portraitSheet } from "./portraitSheet";
import "./portrait-image.css";

export default function PortraitImage({ src, alt, style, ...props }: {
  src: string; alt: string; style?: CSSProperties; "data-testid"?: string;
}) {
  const { url, crop } = portraitSheet(src);
  const clipId = `portrait-cell-${useId().replace(/:/g, "")}`;
  if (!crop) return <img {...props} data-portrait-src={src} src={url} alt={alt} draggable={false} style={style} />;
  return <svg {...props} className="portrait-sheet-cell" data-portrait-src={src} role={alt ? "img" : undefined}
    aria-label={alt || undefined} aria-hidden={!alt || undefined} viewBox={crop.join(" ")}
    width={crop[2]} height={crop[3]} style={style}>
    <defs><clipPath id={clipId}><rect x={crop[0]} y={crop[1]} width={crop[2]} height={crop[3]} /></clipPath></defs>
    <image href={url} clipPath={`url(#${clipId})`} />
  </svg>;
}
