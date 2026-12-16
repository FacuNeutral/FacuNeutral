import { useAdminModeShortcut } from "./zustand/adminMode";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route, Routes } from "react-router-dom";
import { TooltipProvider } from "@/main/components/ui/tooltip";
import { Toaster as Sonner } from "@/main/components/ui/sonner";

import PortfolioPage from "@/main/PortfolioPage";
import NotFoundPage from "@/main/pages/NotFoundPage";

import PagesExplorerIntegration from "@/main/devtools/pages-explorer/layouts/PagesExplorerIntegration";

const queryClient = new QueryClient();

function App() {
   useAdminModeShortcut();
   return (
      <QueryClientProvider client={queryClient}>
         <TooltipProvider>
            <Sonner />
            <PagesExplorerIntegration>
               <Routes>
                  <Route path="/" element={<PortfolioPage />} />
                  <Route path="*" element={<NotFoundPage />} />
               </Routes>
            </PagesExplorerIntegration>
         </TooltipProvider>
      </QueryClientProvider>
   );
}

export default App;
