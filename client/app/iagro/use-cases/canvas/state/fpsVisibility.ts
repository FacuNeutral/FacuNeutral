import { useAdminMode } from "@/main/zustand/adminMode";

export function useFpsVisibility(viewportReady: boolean) {
   const adminMode = useAdminMode(state => state.enabled);
   return adminMode && viewportReady && import.meta.env.VITE_PRODUCTION?.toLowerCase() !== "true";
}
