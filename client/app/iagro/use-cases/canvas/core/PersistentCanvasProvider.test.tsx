// @vitest-environment jsdom
import { useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PersistentCanvasProvider from "./PersistentCanvasProvider";
import { PersistentViewportContext } from "./persistentViewportContext";
import type { CanvasViewportProps } from "./CanvasViewport";
import { useQuickRenderSettings } from "../state/quickRenderSettings";

const lifecycle = vi.hoisted(() => ({ mount: vi.fn(), dispose: vi.fn() }));
vi.mock("./CanvasViewport", () => ({ CanvasViewportRenderer: ({ children, active }: CanvasViewportProps & { active: boolean }) => {
   useLayoutEffect(() => { lifecycle.mount(); return lifecycle.dispose; }, []);
   return <div data-testid="renderer" data-active={active}>{children}</div>;
} }));

function Farm() {
   return <span data-testid="farm">Farm</span>;
}

function Section({ name, diagnostic = false }: { name: string; diagnostic?: boolean }) {
   const persistent = useContext(PersistentViewportContext)!;
   const host = useRef<HTMLDivElement>(null);
   useLayoutEffect(() => {
      persistent.update({ host: host.current!, props: { children: diagnostic ? [<span key="metrics">Metrics</span>, <Farm key="farm-scene" />] : <Farm key="farm-scene" /> }, debug: null });
   }, [persistent, diagnostic]);
   useLayoutEffect(() => {
      const element = host.current!;
      return () => persistent.release(element);
   }, [persistent]);
   return <div data-testid={name} ref={host}><button onClick={persistent.recreate}>Recreate</button></div>;
}

function App({ section }: { section: "designer" | "editor" | "debug" | "lab" | "portraits" }) {
   let content: ReactNode = null;
   if (section === "designer") content = <Section key="designer" name="designer" />;
   if (section === "editor") content = <Section key="editor" name="editor" />;
   if (section === "debug") content = <Section key="debug" name="debug" diagnostic />;
   if (section === "lab") content = <PersistentViewportContext.Provider value={null}><span data-testid="lab">Independent testing canvas</span></PersistentViewportContext.Provider>;
   return <PersistentCanvasProvider>{content}</PersistentCanvasProvider>;
}

afterEach(() => { cleanup(); useQuickRenderSettings.setState({ sceneMode: "full", effectsMode: "full" }); vi.clearAllMocks(); });

it("moves the same renderer and farm between designer, editor and debugging", async () => {
   const view = render(<App section="designer" />);
   const renderer = await screen.findByTestId("renderer"), farm = screen.getByTestId("farm");
   for (const section of ["editor", "debug", "designer"] as const) {
      view.rerender(<App section={section} />);
      expect(screen.getByTestId(section).contains(renderer)).toBe(true);
      expect(screen.getByTestId("farm")).toBe(farm);
   }
   expect(lifecycle.mount).toHaveBeenCalledTimes(1);
   expect(lifecycle.dispose).not.toHaveBeenCalled();
});

it("parks and pauses the farm during testing and portraits, then resumes it", async () => {
   const view = render(<App section="designer" />);
   const renderer = await screen.findByTestId("renderer");
   for (const section of ["lab", "portraits"] as const) {
      view.rerender(<App section={section} />);
      expect(renderer.getAttribute("data-active")).toBe("false");
      expect(renderer.closest('[aria-hidden="true"]')).not.toBeNull();
      view.rerender(<App section="designer" />);
      expect(screen.getByTestId("renderer")).toBe(renderer);
      expect(renderer.getAttribute("data-active")).toBe("true");
   }
   expect(lifecycle.mount).toHaveBeenCalledTimes(1);
});

it("replaces the renderer only on an explicit recreation and disposes it on page exit", async () => {
   const view = render(<App section="debug" />);
   const renderer = await screen.findByTestId("renderer");
   fireEvent.click(screen.getByRole("button", { name: "Recreate" }));
   expect(screen.getByTestId("renderer")).not.toBe(renderer);
   expect(lifecycle.mount).toHaveBeenCalledTimes(2);
   expect(lifecycle.dispose).toHaveBeenCalledTimes(1);
   view.unmount();
   expect(lifecycle.dispose).toHaveBeenCalledTimes(2);
});

it("does not mount a renderer in UI-only mode and disposes an existing renderer", async () => {
   useQuickRenderSettings.setState({ sceneMode: "off" });
   render(<App section="designer" />);
   expect(screen.queryByTestId("renderer")).toBeNull();
   expect(lifecycle.mount).not.toHaveBeenCalled();
   act(() => useQuickRenderSettings.setState({ sceneMode: "full" }));
   await screen.findByTestId("renderer");
   act(() => useQuickRenderSettings.setState({ sceneMode: "off" }));
   expect(screen.queryByTestId("renderer")).toBeNull();
   expect(lifecycle.dispose).toHaveBeenCalledTimes(1);
});
