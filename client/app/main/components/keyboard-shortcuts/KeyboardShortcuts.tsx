import { useId, useRef, type ReactNode } from "react";
import { Keyboard, X } from "lucide-react";
import { useGlobalShortcut, type GlobalShortcut, type ShortcutHelpEntry } from "./useGlobalShortcut";
import "./keyboard-shortcuts.css";

type ShortcutGroup = {
   title: string;
   description?: string;
   entries: readonly ShortcutHelpEntry[];
};

type KeyboardShortcutsProps = {
   shortcut: GlobalShortcut;
   groups: readonly ShortcutGroup[];
   title: string;
   closeLabel: string;
   className?: string;
   children?: ReactNode;
};

const keyLabels: Readonly<Record<string, string>> = {
   Control: "Ctrl",
   Escape: "Esc",
   ArrowDown: "↓",
   ArrowUp: "↑",
   ArrowLeft: "←",
   ArrowRight: "→",
   Home: "Inicio",
   End: "Fin",
};

export default function KeyboardShortcuts({ shortcut, groups, title, closeLabel, className, children }: KeyboardShortcutsProps) {
   const id = useId();
   const dialog = useRef<HTMLDialogElement>(null);
   const trigger = useRef<HTMLButtonElement>(null);
   const closeButton = useRef<HTMLButtonElement>(null);
   const previousFocus = useRef<HTMLElement | null>(null);
   const keys = shortcut.alternatives;

   function close() {
      const element = dialog.current;
      if (!element?.open) return;
      element.close();
      const previous = previousFocus.current;
      previousFocus.current = null;
      if (previous?.isConnected && previous.getClientRects().length && !previous.closest("[inert]")) {
         previous.focus({ preventScroll: true });
      } else {
         trigger.current?.focus({ preventScroll: true });
      }
   }

   function toggle() {
      const element = dialog.current;
      if (!element) return;
      if (element.open) {
         close();
         return;
      }
      const active = document.activeElement;
      previousFocus.current = active instanceof HTMLElement && active !== document.body ? active : null;
      element.showModal();
      closeButton.current?.focus();
   }

   useGlobalShortcut(shortcut, toggle);

   return <>
      <button ref={trigger} type="button" className={className} onClick={toggle}
         aria-label={title} aria-haspopup="dialog" aria-controls={id}
         aria-keyshortcuts={keys.map(combination => combination.join("+")).join(" ")}
         title={`${title} (${keys[0].map(key => keyLabels[key] ?? key).join(" + ")})`}>
         <Keyboard size={20} aria-hidden="true" />
         {children}
      </button>
      <dialog ref={dialog} id={id} className="keyboard-shortcuts-dialog" aria-labelledby={`${id}-title`}
         onKeyDown={event => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            close();
         }}
         onCancel={event => { event.preventDefault(); close(); }}
         onClick={event => {
            if (event.target === event.currentTarget) close();
         }}>
         <div className="keyboard-shortcuts-panel">
            <header className="keyboard-shortcuts-header">
               <Keyboard size={22} aria-hidden="true" />
               <h2 id={`${id}-title`}>{title}</h2>
               <button ref={closeButton} type="button" className="keyboard-shortcuts-close"
                  aria-label={closeLabel} onClick={close}>
                  <X size={19} aria-hidden="true" />
               </button>
            </header>
            <div className="keyboard-shortcuts-groups" tabIndex={0} role="region" aria-labelledby={`${id}-title`}>
               {groups.map(group => <section key={group.title} className="keyboard-shortcuts-group">
                  <h3>{group.title}</h3>
                  {group.description && <p>{group.description}</p>}
                  <dl>
                     {group.entries.map(entry => <div className="keyboard-shortcuts-entry" key={entry.id}>
                        <dt>{entry.description}</dt>
                        <dd>
                           {entry.alternatives.map((combination, index) => <span className="keyboard-shortcuts-combination" key={combination.join("+")}>
                              {index > 0 && <span className="keyboard-shortcuts-keys-separator">/</span>}
                              {combination.map(key => <kbd key={key}>{keyLabels[key] ?? key}</kbd>)}
                           </span>)}
                        </dd>
                     </div>)}
                  </dl>
               </section>)}
            </div>
         </div>
      </dialog>
   </>;
}
