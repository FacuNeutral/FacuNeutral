import { memo, type CSSProperties } from "react";

const SensorIllustration = memo(function SensorIllustration({ kind, name }: { kind: string; name: string }) {
   return <svg className={`sensor-illustration sensor-illustration-${kind}`} viewBox="0 0 160 120" role="img" aria-label={name} fill="none">
      <ellipse cx="80" cy="106" rx="43" ry="5" fill="#000" opacity=".4" />
      {kind === "supplies" ? <>
         <path d="m45 35 35-10 35 10-8 45-22 12H70L52 80Z" fill="#8e9992" stroke="#c7d0ca" />
         <path d="m45 35 35 10 35-10M80 45v45" stroke="#4b5750" strokeWidth="2" />
         <path d="m43 31 37-11 37 11-2 7-35 10-35-10Z" fill="#c3cbc4" stroke="#e5ebe5" />
         <path d="M46 100v5c0 11 68 11 68 0v-5" fill="#315a4e" stroke="currentColor" strokeWidth="1.5" />
         <ellipse cx="80" cy="100" rx="34" ry="10" fill="#274a3f" stroke="currentColor" strokeWidth="2.5" />
         <ellipse cx="80" cy="100" rx="25" ry="6" fill="#3de0c526" stroke="#a5eadb" strokeWidth=".7" />
         <path d="M67 87v10m26-10v10" stroke="#b4c4b9" strokeWidth="4" />
         <rect x="68" y="104" width="24" height="7" rx="1.5" fill="#122a22" stroke="currentColor" strokeWidth=".6" />
         <path d="M74 107h12" stroke="currentColor" strokeWidth="1.4" />
         <rect x="92" y="49" width="29" height="27" rx="3" fill="#34483b" stroke="#bdcbbf" />
         <path d="M99 68v-7m7 7V56m7 12v-4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
         <circle cx="115" cy="53" r="1.5" fill="currentColor" />
      </> : kind === "internet" ? <>
         <path d="M48 68 42 22m69 45 7-45" stroke="#c9d3cc" strokeWidth="5" strokeLinecap="round" />
         <path d="m35 74 48-12 44 13-5 21-49 11-38-14Z" fill="#708177" stroke="#c4d0c6" />
         <path d="m35 74 38 13 54-12M73 87v20" stroke="#d3dcd5" />
         <path d="m80 96 30-7" stroke="#2c4637" strokeWidth="5" />
         {[0, 1, 2].map(index => <circle key={index} cx={49 + index * 7} cy={88 + index * 2} r="1.8" fill="currentColor" />)}
         <path d="M64 39q17-16 34 0m-27 8q10-10 20 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
         <circle cx="81" cy="53" r="2" fill="currentColor" />
      </> : kind === "weather" ? <>
         <path d="M80 37v65m-3-36H42m38 9h35" stroke="#b8c9c1" strokeWidth="4" strokeLinecap="round" />
         <path d="m80 99-22 9m22-9 22 9" stroke="#748d7e" strokeWidth="4" strokeLinecap="round" />
         <g className="sensor-weather-cups">
            <path d="m80 29-27-9m27 9 28-10m-28 10 2 13" stroke="#a4c0b1" strokeWidth="2.5" />
            <path d="M40 16q11-9 22 0v5q-11 9-22 0Zm60-1q11-9 22 0v5q-11 9-22 0ZM73 41q10-7 20 0v4q-10 8-20 0Z" fill="#b7d6c5" stroke="#e5f5ea" />
            <ellipse cx="80" cy="29" rx="4" ry="3" fill="currentColor" />
         </g>
         <path d="M29 57h28l-5 14H34Z" fill="#8bb6a3" stroke="#d6eee0" />
         <ellipse cx="43" cy="57" rx="14" ry="4" fill="#1e4d3a" stroke="currentColor" strokeWidth="1.5" />
         <path d="M38 72h10v14H38Z" fill="#5e8975" stroke="#c2dacb" />
         <path d="M113 67h11v19h-11Z" fill="#375a46" stroke="#a6c6b1" />
         <path d="m111 65 14-4 3 5-15 4Z" fill="#b5cfbd" />
         <path d="m72 52 16-3 4 8-20 4Z" fill="#bed6c6" />
         {[64, 70, 76].map(y => <path key={y} d={`m72 ${y} 17-3v4l-17 3Z`} fill="#8da997" stroke="#d2e2d6" strokeWidth=".5" />)}
         <g className="sensor-weather-rain" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m32 35-2 7m14-5-2 7m14-12-2 7" /></g>
         <path className="sensor-weather-wind" d="M99 37h31c12 0 13-13 3-13m-30 22h29c10 0 11 11 2 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity=".8" />
      </> : kind === "air" ? <>
         <path d="m50 31 52-8 13 10v63l-52 9-13-11Z" fill="#68736e" stroke="#a2aea6" />
         <path d="m50 31 13 10 52-8M63 41v64" stroke="#bec9c1" />
         <path d="m72 49 33-5v18l-33 5Z" fill="#1d2924" stroke="#88998e" />
         <path d="m77 58 5-1 3-5 5 8 4-6 6-1" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
         {[77, 83, 89].map(y => <path key={y} d={`m74 ${y} 29-4`} stroke="#26362d" strokeWidth="2" strokeLinecap="round" />)}
         <g className="sensor-air-streams" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none">
            {["M145 60C128 60 124 75 91 75", "M142 84C124 89 117 80 88 81", "M136 108C117 105 116 86 91 87", "M19 65C36 58 46 78 78 77", "M22 103C43 105 49 88 80 87", "M149 72C130 69 118 81 96 81"].map((path, index) => <path key={path} d={path} pathLength="1" style={{ "--air-duration": `${1900 + index * 317}ms`, "--air-delay": `${-index * 713}ms` } as CSSProperties} />)}
         </g>
      </> : <>
         <path d="M57 76v22H36" stroke="#86938d" strokeWidth="8" strokeLinejoin="round" />
         <rect x="27" y="87" width="9" height="23" rx="2" fill="#abb7af" />
         <path d="m40 38 57-11 29 18-7 36-57 9-25-20Z" fill="#c1c9c3" stroke="#edf1ed" />
         <path d="m62 55 64-10-7 36-57 9Z" fill="#39483f" />
         <path d="m36 36 61-12 33 19-68 13-28-15Z" fill="#e1e5dd" />
         <g className="sensor-camera-lens">
            <ellipse cx="94" cy="66" rx="17" ry="19" transform="rotate(12 94 66)" fill="#101d18" stroke="#8a9f91" strokeWidth="2" />
            <ellipse cx="94" cy="66" rx="10" ry="12" fill="#344d40" />
            <ellipse cx="90" cy="61" rx="4" ry="5" fill="currentColor" opacity=".8" />
         </g>
         <g className="sensor-camera-scan" fill="none" stroke="currentColor" strokeWidth=".8" strokeLinecap="round">
            <path d="m103 61 40-14m-38 19 43 1m-45 5 40 17" />
            <path className="sensor-camera-scan-front" d="M131 51q12 16 0 33" />
         </g>
         <circle cx="110" cy="51" r="2" fill="currentColor" />
      </>}
   </svg>;
});

export default SensorIllustration;
