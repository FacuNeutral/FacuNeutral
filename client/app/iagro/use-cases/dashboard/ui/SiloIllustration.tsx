import { useId } from "react";

export default function SiloIllustration({ kind }: { kind: "water" | "corn" }) {
   const id = useId();
   const paint = (name: string) => `url(#${id}-${name})`;
   const body = "M50 43v51c0 20 80 20 80 0V43Z";
   const legs = "M59 99v21m63-21v21";
   const roof = "m50 43 40-26 40 26c-16 17-63 17-80 0Z";
   return <svg className="farm-overview-sculpture" data-kind={kind} viewBox="0 0 180 140" fill="none" aria-hidden="true">
      <defs>
         <clipPath id={id + "-interior"}><path d={body} /></clipPath>
         <linearGradient id={id + "-body"} x1="35" y1="40" x2="140" y2="100" gradientUnits="userSpaceOnUse"><stop stopColor="#b6c8c2" /><stop offset=".32" stopColor="#657b73" /><stop offset=".68" stopColor="#364e46" /><stop offset="1" stopColor="#182d26" /></linearGradient>
         <linearGradient id={id + "-top"} x1="50" y1="25" x2="120" y2="65" gradientUnits="userSpaceOnUse"><stop stopColor="#d7e0dc" /><stop offset="1" stopColor="#5b7369" /></linearGradient>
         <linearGradient id={id + "-fill"} x1="50" y1="60" x2="132" y2="100" gradientUnits="userSpaceOnUse"><stop stopColor={kind === "corn" ? "#e5c581" : "#8bc9c0"} /><stop offset="1" stopColor={kind === "corn" ? "#80622f" : "#2c726a"} /></linearGradient>
         <radialGradient id={id + "-shadow"}><stop stopColor="#000" stopOpacity=".45" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="94" cy="122" rx="68" ry="14" fill={paint("shadow")} />
         <path d={legs} stroke="#4e645b" strokeWidth="5" strokeLinecap="round" />
         <path d={body} fill={paint("body")} />
         <g clipPath={paint("interior")}>
            <path className="farm-silo-fill" d="M50 43c0 20 80 20 80 0v78H50Z" fill={paint("fill")} opacity=".88" />
         </g>
         <path d={body} stroke="#b0c3b9" strokeOpacity=".4" />
         <ellipse cx="90" cy="43" rx="40" ry="15" fill={paint("top")} />
         {kind === "corn" ? <path d={roof} fill={paint("top")} stroke="#bdc8b9" strokeOpacity=".45" /> : <ellipse cx="90" cy="40" rx="16" ry="6" fill="#536e63" stroke="#b3c9bf" />}
         <path d="M59 57v35" stroke="#e4ede7" strokeOpacity=".23" strokeWidth="4" strokeLinecap="round" />
         <path d="M119 59v33" stroke="#101e18" strokeOpacity=".5" strokeWidth="3" />
         <path d="M87 72v22m6-22v22" stroke="#e2ede6" strokeOpacity=".6" />
         <path d="M75 105c10 3 24 3 35 0" stroke="#b4cdc1" strokeOpacity=".4" />
   </svg>;
}
