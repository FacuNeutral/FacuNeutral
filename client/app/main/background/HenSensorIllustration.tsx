import { useId } from "react";

export default function HenSensorIllustration() {
   const feathers = useId();
   const casing = useId();
   const shadow = useId();
   return <svg viewBox="0 0 180 108" fill="none" aria-hidden="true">
      <defs>
         <linearGradient id={feathers} x2=".35" y2="1">
            <stop stopColor="#fffef3" />
            <stop offset=".55" stopColor="#f8ebd4" />
            <stop offset="1" stopColor="#bc9f91" />
         </linearGradient>
         <linearGradient id={casing} x2=".7" y2="1">
            <stop stopColor="#defff2" /><stop offset="1" stopColor="#6bc4a8" />
         </linearGradient>
         <radialGradient id={shadow}>
            <stop stopColor="#090718" stopOpacity=".8" /><stop offset="1" stopOpacity="0" />
         </radialGradient>
      </defs>
      <ellipse cx="88" cy="94" rx="87" ry="14" fill={`url(#${shadow})`} />
      <g strokeLinecap="round" strokeLinejoin="round">
         <path stroke="#d47b39" strokeWidth="4" d="M52 76V91L46 94M52 91L61 93M73 76V91L68 95M73 91L83 94" />
         <path stroke="#ffbf58" strokeWidth="2" d="M53 84V90L60 92M74 84V90L82 93" />
         <path fill="#baa5a0" d="M45 57Q24 28 13 40Q12 55 36 66Z" />
         <path fill={`url(#${feathers})`} stroke="#fff5dd" d="M33 61Q16 49 18 27Q30 26 39 41Q34 25 42 24Q52 29 51 43L68 42L91 36Q111 74 76 83Q42 91 33 61Z" />
         <path fill="#a68a80" opacity=".5" d="M29 54Q58 44 76 51Q76 79 51 75Q39 72 29 54" />
         <path fill={`url(#${feathers})`} stroke="#fffbec" d="M28 51C45 52 59 35 71 53C81 70 56 80 42 66L50 65Q38 65 34 58L43 59Z" />
         <path fill="#bd3647" d="M88 37Q82 54 93 53Q104 50 95 37Z" />
         <path fill="#fa6055" stroke="#ff9081" d="M65 27Q54 9 69 15C68 2 82 2 81 15C92 4 98 18 88 24Z" />
         <path fill="#ce3441" d="M63 22Q80 15 92 19L87 27H67Z" />
         <path fill={`url(#${feathers})`} stroke="#fffbea" d="M51 45C64 38 56 20 76 19Q96 17 96 36L89 41L92 53L83 49L79 58L71 50L61 54L63 46Z" />
         <path fill="#f59a35" d="M92 31L105 38L92 42L89 37Z" />
         <path fill="#ffda68" d="M92 31L105 38L89 37Z" />
         <circle cx="81" cy="32" r="4.5" fill="#34252b" />
         <circle cx="82" cy="30.5" r="1.5" fill="white" />
         <ellipse cx="76" cy="40" rx="5" ry="2.5" fill="#f3ae89" />

         <path fill="#428e7b" d="M111 89L124 84H146L158 89V93L144 97H122L111 93Z" />
         <path fill="#96d6bd" d="M111 89L124 84H146L158 89L144 93H122Z" />
         <path fill="#31695f" d="M129 67H141V89L135 91L129 89Z" />
         <path fill="#ade6d2" d="M129 71H135V91L129 89Z" />
         <rect x="115" y="34" width="42" height="42" rx="8" fill="#388e7b" />
         <rect x="110" y="32" width="41" height="41" rx="8" fill={`url(#${casing})`} stroke="#ceffeb" />
         <rect x="115" y="38" width="31" height="20" rx="5" fill="#133c3b" />
         <path stroke="#68ffc2" strokeWidth="2.5" d="M120 49H125L129 43L133 53L137 47H141" />
         <path stroke="#337767" strokeWidth="2.5" d="M121 63V67M126 63V67M131 63V67" />
         <circle cx="141" cy="65" r="3" fill="#caff8d" />
         <path stroke="#60dbb1" strokeWidth="4" d="M119 15Q132 3 145 15M125 21Q132 15 139 21" />
         <circle cx="132" cy="26" r="2.5" fill="#91ffda" />
      </g>
   </svg>;
}
