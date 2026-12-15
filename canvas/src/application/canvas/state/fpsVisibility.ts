import { create } from "zustand";
import { persist } from "zustand/middleware";

export const useFpsVisibility = create<{ visible: boolean; toggle: () => void }>()(
   persist(
      set => ({
         visible: false,
         toggle: () => set(state => ({ visible: !state.visible })),
      }),
      { name: "poultry-track:canvas-fps", partialize: state => ({ visible: state.visible }) },
   ),
);
