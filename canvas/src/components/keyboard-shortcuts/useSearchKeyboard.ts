import { useLayoutEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { isPlainKey } from "./useGlobalShortcut";

type SearchKeyboardOptions = {
   input: RefObject<HTMLInputElement | null>;
   results: RefObject<HTMLElement | null>;
   open: boolean;
   setOpen: (open: boolean) => void;
};

/** Navigate a search form whose results are native links. */
export function useSearchKeyboard({ input, results, open, setOpen }: SearchKeyboardOptions) {
   const pendingEdge = useRef<"first" | "last" | null>(null);

   useLayoutEffect(() => {
      if (!open || !pendingEdge.current) return;
      const links = results.current?.querySelectorAll<HTMLAnchorElement>("a[href]");
      if (links?.length) links[pendingEdge.current === "first" ? 0 : links.length - 1].focus();
      pendingEdge.current = null;
   }, [open, results]);

   function focusSearch() {
      input.current?.focus();
      setOpen(true);
   }

   function onKeyDown(event: ReactKeyboardEvent<HTMLFormElement>) {
      if (event.defaultPrevented) return;
      const { key, ctrlKey, altKey, metaKey } = event;
      const isTextKey = Array.from(key).length === 1 || key === "Dead" || key === "Process";
      const isEditKey = isTextKey || key === "Backspace" || key === "Delete";
      const hasShortcutModifier = metaKey || ((ctrlKey || altKey) && !event.getModifierState("AltGraph"));
      if (isEditKey && !hasShortcutModifier && results.current?.contains(event.target as Node)) {
         input.current?.focus();
         return;
      }

      if (!isPlainKey(event.nativeEvent)) return;
      if (event.key === "Escape" && open) {
         event.preventDefault();
         input.current?.focus();
         setOpen(false);
         return;
      }

      const isArrow = event.key === "ArrowDown" || event.key === "ArrowUp";
      const isEdge = event.key === "Home" || event.key === "End";
      if (!isArrow && !isEdge) return;
      const links = Array.from(results.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? []);
      const index = links.indexOf(event.target as HTMLAnchorElement);
      const fromInput = event.target === input.current;
      if (index === -1 && !(isArrow && fromInput)) return;

      event.preventDefault();
      if (!open) {
         pendingEdge.current = event.key === "ArrowUp" ? "last" : "first";
         setOpen(true);
         return;
      }

      if (event.key === "Home") links[0]?.focus();
      else if (event.key === "End" || (fromInput && event.key === "ArrowUp")) links[links.length - 1]?.focus();
      else if (event.key === "ArrowDown") (links[index + 1] ?? links[0])?.focus();
      else (index === 0 ? input.current : links[index - 1])?.focus();
   }

   return { focusSearch, onKeyDown };
}
