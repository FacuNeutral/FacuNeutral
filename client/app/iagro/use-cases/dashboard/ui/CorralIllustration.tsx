import { useId } from "react";

export default function CorralIllustration() {
   const roof = useId();
   const ground = useId();
   return <svg className="farm-corral-art" viewBox="0 0 180 108" fill="none" aria-hidden="true">
      <defs>
         <linearGradient id={roof} x1="49" y1="17" x2="122" y2="53" gradientUnits="userSpaceOnUse">
            <stop stopColor="#b6c8bb" />
            <stop offset="1" stopColor="#51675e" />
         </linearGradient>
         <linearGradient id={ground} x1="49" y1="62" x2="125" y2="99" gradientUnits="userSpaceOnUse">
            <stop stopColor="#637a61" />
            <stop offset="1" stopColor="#354a40" />
         </linearGradient>
      </defs>
      <path d="m14 76 77-32 75 27-68 34Z" fill="#101d18" opacity=".45" />
      <path d="m22 71 73-29 64 27-64 30Z" fill={`url(#${ground})`} stroke="#899e83" strokeOpacity=".55" />
      <path d="m43 43 24 11v21L43 65Z" fill="#667a6c" stroke="#9eb0a0" strokeOpacity=".65" />
      <path d="m67 54 53-20v20L67 75Z" fill="#42584e" stroke="#a8bbad" strokeOpacity=".5" />
      <path d="m37 45 14-24 15 38Z" fill="#778d7d" stroke="#c8d3c8" />
      <path d="m51 21 56-15 19 29-60 24Z" fill={`url(#${roof})`} stroke="#c8d3c8" />
      <path d="m54 30 57-18m-53 25 58-19m-55 27 59-21m-56 29 60-23" stroke="#dce5db" strokeOpacity=".32" />
      <path d="m81 70 15-6V49l-15 6Z" fill="#25382f" stroke="#9eae9e" strokeOpacity=".65" />
      <path d="m22 63 73 27 64-30M22 69l73 27 64-30" stroke="#a1b29a" strokeWidth="2" strokeLinejoin="round" />
      <path d="M22 59v14m18-7v14m18-7v14m18-7v14m19-7v14m16-21v14m16-22v14m16-21v14m16-22v14" stroke="#cad4bb" strokeWidth="2.5" strokeLinecap="round" />
      <g className="farm-corral-wind" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
         <path pathLength="100" d="M5 47c17-14 31-14 45-7s25 7 38-1 29-3 46-13 29-12 40-7" />
         <path pathLength="100" d="M4 61c17-11 29-9 40-3s25 10 41 2 32-6 49-15 27-10 40-5" />
         <path pathLength="100" d="M35 81c15-6 27-6 40-1s28 5 42-4 32-16 55-15" />
      </g>
   </svg>;
}
