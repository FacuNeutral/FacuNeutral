import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import PortfolioNavigation from "@/main/components/PortfolioNavigation";
import PortfolioOverview, { PortfolioSampleDemo } from "@/main/components/PortfolioOverview";
import { projectLogo, resolvePortfolioView, type PortfolioOverviewSectionId, type PortfolioSectionId } from "@/main/data/portfolioProjects";

const Demo = lazy(() => import("@/iagro/use-cases/Demo"));

export default function PortfolioPage() {
   const [params] = useSearchParams();
   const { hash } = useLocation();
   const { project, section, isSimulation } = resolvePortfolioView(params, hash);
   const [activeSectionId, setActiveSectionId] = useState<PortfolioSectionId>();
   const [overviewSection, setOverviewSection] = useState<PortfolioOverviewSectionId>("portada");

   useEffect(() => {
      const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!icon || !project) return;
      const original = icon.href;
      icon.href = projectLogo(project);
      return () => { icon.href = original; };
   }, [project]);

   const destination = params.get("portfolio");
   if (project?.slug && destination?.split("/")[0] === project.id) {
      const next = new URLSearchParams(params);
      next.set("portfolio", project.slug + destination.slice(project.id.length));
      return <Navigate replace to={{ search: next.toString(), hash }} />;
   }

   if (isSimulation && project) {
      if (!project.sample) return <Suspense fallback={<p role="status">Iniciando interfaz…</p>}>
         <Demo params={params}>
            <PortfolioNavigation project={project} section={section} sidebarOnly />
         </Demo>
      </Suspense>;
      return <main data-portfolio-demo className="canvas-page relative h-dvh w-full overflow-hidden bg-canvas">
         <PortfolioNavigation project={project} section={section} sidebarOnly />
         <div className="canvas-page-content">
            <PortfolioSampleDemo key={project.id} project={project} />
         </div>
      </main>;
   }

   const activeSection = project?.sections.find(entry => entry.id === activeSectionId);
   return <main data-canvas-page data-portfolio-editorial className="canvas-page relative h-dvh w-full overflow-hidden bg-canvas">
      <PortfolioNavigation section={activeSection} project={project} overviewSection={overviewSection} />
      <div className="canvas-page-content">
         <PortfolioOverview target={section?.id} project={project} params={params}
            onSectionChange={setActiveSectionId} onOverviewSectionChange={setOverviewSection} />
      </div>
   </main>;
}
