import { staticCanvas } from "../../staticCanvas";
import { useAdminMode } from "@/main/zustand/adminMode";

export function useFpsVisibility(viewportReady: boolean) {
   const adminMode = useAdminMode(state => state.enabled);
   return adminMode && viewportReady && !staticCanvas;
}
