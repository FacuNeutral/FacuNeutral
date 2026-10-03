//* @type Shell
//* @context Global
//* @utility Providers globales y tabla de rutas. Monta el canvas 3D en la raiz y la landing en /landing.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster as Sonner } from "@/components/ui/sonner";

import CanvasPage from "@/pages/CanvasPage";
import LandingPage from "@/pages/LandingPage";
import NotFoundPage from "@/pages/NotFoundPage";

import PagesExplorerIntegration from "@/devtools/pages-explorer/layouts/PagesExplorerIntegration";

const queryClient = new QueryClient();

const App = () => (
   <QueryClientProvider client={queryClient}>
      <TooltipProvider>
         <Sonner />
         <BrowserRouter>
            <PagesExplorerIntegration>
               <Routes>
                  <Route path="/" element={<CanvasPage />} />
                  <Route path="/landing" element={<LandingPage />} />
                  <Route path="*" element={<NotFoundPage />} />
               </Routes>
            </PagesExplorerIntegration>
         </BrowserRouter>
      </TooltipProvider>
   </QueryClientProvider>
);

export default App;
