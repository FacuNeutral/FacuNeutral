import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { matchesShortcut, useGlobalShortcut, type GlobalShortcut } from "@/main/components/keyboard-shortcuts/useGlobalShortcut";

const adminShortcut = {
   id: "admin-mode",
   alternatives: [["Control", "Alt", "a"]],
   description: "Alternar modo administrador con tres pulsaciones",
   allowInDialog: true,
} satisfies GlobalShortcut;
const MAX_PRESS_GAP_MS = 1000;
const adminToast = { id: "developer-mode", position: "top-center" } as const;

const adminKey = "portfolio:admin-mode:v1";

function readAdminMode() {
   try {
      return localStorage.getItem(adminKey) === "true";
   } catch {
      return false;
   }
}

export const useAdminMode = create<{ enabled: boolean }>(() => ({ enabled: readAdminMode() }));

export function useAdminModeShortcut() {
   const sequence = useRef({ presses: 0, lastPress: -Infinity });
   useEffect(() => {
      const reset = () => { sequence.current = { presses: 0, lastPress: -Infinity }; };
      const resetOnOtherKey = (event: KeyboardEvent) => {
         if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) return;
         if (matchesShortcut(event, adminShortcut.alternatives[0])) return;
         reset();
      };
      window.addEventListener("keydown", resetOnOtherKey, true);
      window.addEventListener("blur", reset);
      return () => {
         window.removeEventListener("keydown", resetOnOtherKey, true);
         window.removeEventListener("blur", reset);
      };
   }, []);
   useGlobalShortcut(adminShortcut, () => {
      const now = performance.now();
      const presses = now - sequence.current.lastPress <= MAX_PRESS_GAP_MS ? sequence.current.presses + 1 : 1;
      sequence.current = { presses: presses === 3 ? 0 : presses, lastPress: now };
      if (presses !== 3) return;
      const enabled = !useAdminMode.getState().enabled;
      useAdminMode.setState({ enabled });
      try {
         if (enabled) localStorage.setItem(adminKey, "true");
         else localStorage.removeItem(adminKey);
      } catch {
         // The shortcut still works when browser storage is unavailable.
      }
      if (enabled) {
         toast.error("Developer mode activated", {
            ...adminToast,
            style: { backgroundColor: "#a61b32", borderColor: "#e36a79", color: "#fff5f6" },
         });
      } else {
         toast.success("Developer mode deactivated", {
            ...adminToast,
            style: { backgroundColor: "#7ef0da", borderColor: "#43c8b1", color: "#073c34" },
         });
      }
   });
}
