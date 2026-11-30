import story from "../data/environment-story.json";

export default function DeveloperCredit() {
   const credit = story.ui.developerCredit;
   return <div className="story-credit story-glass">
      <span>{credit.label} <a className="rounded underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" href={credit.linkedinUrl} target="_blank" rel="noopener noreferrer">{credit.name}</a></span>
      <span aria-hidden="true">|</span>
      <a className="rounded underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" href={credit.githubUrl} target="_blank" rel="noopener noreferrer">{credit.githubLabel}</a>
   </div>;
}
