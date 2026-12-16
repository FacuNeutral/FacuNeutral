//* @type Component
//* @context Canvas
//* @utility Floating status overlays for the chicken: sleeping "z" and the rooster crow.

import { Html } from "@react-three/drei";

export function Zzz() {
   return (
      <Html position={[0.3, 1.5, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
         <style>{`
            @keyframes chicken-zzz {
               0% { opacity: 0; transform: translate(0, 8px) scale(0.5); }
               20% { opacity: 1; }
               100% { opacity: 0; transform: translate(14px, -26px) scale(1.2); }
            }
            .chicken-zzz { position: absolute; left: 0; bottom: 0; color: #fff; font: bold 18px sans-serif;
               text-shadow: 0 0 3px rgba(0,0,0,0.6); opacity: 0; animation: chicken-zzz 1.5s linear infinite; }
         `}</style>
         {[0, 0.5, 1].map((delay) => (
            <span key={delay} className="chicken-zzz" style={{ animationDelay: `${delay}s` }}>
               z
            </span>
         ))}
      </Html>
   );
}
export function Crow() {
   return (
      <Html position={[0.3, 1.95, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
         <span style={{ color: "#fff", font: "bold 16px sans-serif", whiteSpace: "nowrap", textShadow: "0 0 3px rgba(0,0,0,0.7)" }}>
            ¡Quiquiriquí!
         </span>
      </Html>
   );
}
