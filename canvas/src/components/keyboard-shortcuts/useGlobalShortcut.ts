import { useEffect, useEffectEvent } from "react";

type ModifierKey = "Control" | "Alt" | "Shift" | "Meta";
export type ShortcutKeys = readonly [...ModifierKey[], string];

export type ShortcutHelpEntry = {
   id: string;
   alternatives: readonly ShortcutKeys[];
   description: string;
};

export type GlobalShortcut = ShortcutHelpEntry & {
   alternatives: readonly [ShortcutKeys, ...ShortcutKeys[]];
   allowInDialog?: boolean;
};

type Registration = { shortcut: GlobalShortcut; run: () => void };
const registrations: Registration[] = [];

export function isPlainKey(event: KeyboardEvent) {
   return !event.isComposing && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
}

export function matchesShortcut(event: KeyboardEvent, keys: ShortcutKeys) {
   const key = keys[keys.length - 1];
   const fallbackKey = /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : event.code;
   const eventKey = !event.key || event.key === "Unidentified" ? fallbackKey : event.key;
   return !event.isComposing && !event.getModifierState("AltGraph") &&
      event.ctrlKey === keys.includes("Control") && event.altKey === keys.includes("Alt") &&
      event.shiftKey === keys.includes("Shift") && event.metaKey === keys.includes("Meta") &&
      eventKey.toLowerCase() === key.toLowerCase();
}

function handleKeyDown(event: KeyboardEvent) {
   if (event.defaultPrevented) return;
   for (let index = registrations.length - 1; index >= 0; index--) {
      const { shortcut, run } = registrations[index];
      if (!shortcut.alternatives.some(keys => matchesShortcut(event, keys))) continue;
      const element = event.target instanceof Element ? event.target : document.activeElement;
      event.preventDefault();
      if (!shortcut.allowInDialog && element?.closest('dialog[open], [role="dialog"][aria-modal="true"]')) return;
      if (!event.repeat) run();
      return;
   }
}

/** Register a window shortcut while its owning React component is mounted. */
export function useGlobalShortcut(shortcut: GlobalShortcut, handler: () => void) {
   const run = useEffectEvent(handler);
   useEffect(() => {
      const registration = { shortcut, run: () => run() };
      if (!registrations.length) window.addEventListener("keydown", handleKeyDown);
      registrations.push(registration);
      return () => {
         registrations.splice(registrations.indexOf(registration), 1);
         if (!registrations.length) window.removeEventListener("keydown", handleKeyDown);
      };
   }, [shortcut]);
}
