import { createContext } from "react";
import type { CanvasViewportProps } from "./CanvasViewport";
import type { DebugOptions } from "../development/debug/debugOptions";

export interface PersistentViewportRegistration {
   host: HTMLDivElement;
   props: CanvasViewportProps;
   debug: DebugOptions | null;
}

export const PersistentViewportContext = createContext<{
   update: (registration: PersistentViewportRegistration) => void;
   release: (host: HTMLDivElement) => void;
   recreate: () => void;
} | null>(null);
