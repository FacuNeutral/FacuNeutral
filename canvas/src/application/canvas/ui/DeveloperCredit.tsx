import story from "../data/environment-story.json";

/** Shared attribution shown during loading and beneath the app. */
export default function DeveloperCredit({ className = "" }: { className?: string }) {
   const credit = story.ui.developerCredit;
   return <div className={`flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-center text-xs leading-5 text-slate-200 drop-shadow-md ${className}`}>
      <span>{credit.label} <a className="rounded font-bold text-teal-300 underline underline-offset-4 hover:text-teal-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" href={credit.linkedinUrl} target="_blank" rel="noopener noreferrer">{credit.name}</a></span><span aria-hidden="true">|</span>
      <a className="inline-flex items-center gap-1 rounded text-inherit underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" href={credit.githubUrl} target="_blank" rel="noopener noreferrer">{credit.githubLabel}</a>
   </div>;
}
