import { useId } from "react";
import SiloIllustration from "./SiloIllustration";

export default function SuppliesIllustration() {
   const burlap = useId();
   const sack = useId();
   return <span className="farm-supplies-art" aria-hidden="true">
      <SiloIllustration kind="water" />
      <SiloIllustration kind="corn" />
      <svg className="farm-supply-sacks" viewBox="0 0 80 30" fill="none">
         <defs>
            <linearGradient id={burlap} x2="0" y2="1">
               <stop stopColor="#e2c18b" />
               <stop offset=".53" stopColor="#b28b58" />
               <stop offset="1" stopColor="#67482c" />
            </linearGradient>
            <g id={sack}>
               <ellipse cx="12" cy="26" rx="11" ry="2.7" fill="#101711" opacity=".42" />
               <path d="M7 3c4 1 6 1 10 0l-2 6c5 4 7 10 5 14-2 4-15 4-17 0C1 19 4 13 9 9Z" fill={`url(#${burlap})`} />
               <path d="M8 9c2 1 5 1 8 0M5 22c2 2 12 3 15 0" stroke="#e1be8a" strokeWidth="1.1" strokeLinecap="round" />
            </g>
         </defs>
         <g transform="translate(3 0)">
            <use href={`#${sack}`} />
            <ellipse cx="12" cy="17" rx="2.3" ry="3.8" fill="#efc263" transform="rotate(25 12 17)" />
            <path d="m10 17 4 1m-3-4 3 2" stroke="#92602e" strokeWidth=".65" />
         </g>
         <g transform="translate(54 0)">
            <use href={`#${sack}`} />
            <path d="M8 17h8m-4-4v8m-3-7 6 6m0-6-6 6" stroke="#efc263" strokeWidth="1.3" strokeLinecap="round" />
            <circle cx="12" cy="17" r="2" fill="#5a432c" />
         </g>
      </svg>
   </span>;
}
