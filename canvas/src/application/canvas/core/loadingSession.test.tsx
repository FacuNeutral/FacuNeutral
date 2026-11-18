// @vitest-environment jsdom
import { act, waitFor, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useContext } from "react";
import { LoadingHologramContext } from "./LoadingHologram";
import { afterEach, expect, it, vi } from "vitest";
import { LoadingSession } from "./loadingSession";
import { INITIAL, useLoadingSession } from "./loadingContext";
import { IntroductionLoadingStatus } from "../ui/SensorIntroduction";
import * as sceneCache from "./persistentSceneCache";

afterEach(cleanup);
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

it("reports inline loading without covering the introduction or waiting for hologram departure", async () => {
   const complete = vi.fn(), progress = vi.fn();
   function InlineReporter() {
      const session = useLoadingSession()!;
      const hologram = useContext(LoadingHologramContext);
      expect(hologram).toBeNull();
      return <>
         <button onClick={() => session.report({ progress: 45, label: "Entorno", complete: false })}>Progress</button>
         <button onClick={() => session.report({ progress: 100, label: "Listo", complete: true })}>Finish</button>
      </>;
   }
   render(<LoadingSession inline onComplete={complete} onProgress={progress}><InlineReporter /></LoadingSession>);
   expect(document.querySelector(".scenario-loading-container")).toBeNull();
   fireEvent.click(screen.getByText("Progress"));
   expect(progress).toHaveBeenLastCalledWith({ progress: 45, label: "Entorno", complete: false });
   expect(complete).not.toHaveBeenCalled();
   fireEvent.click(screen.getByText("Finish"));
   await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
});

it("keeps inline loading blocked and reports errors instead of opening a global overlay", () => {
   const complete = vi.fn(), progress = vi.fn();
   render(<LoadingSession inline onComplete={complete} onProgress={progress}><Reporter /></LoadingSession>);
   fireEvent.click(screen.getByText("Simulate failure"));
   expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({ error: "Missing model", progress: 35 }));
   expect(document.querySelector(".scenario-loading-container")).toBeNull();
   expect(complete).not.toHaveBeenCalled();
});

function Reporter() {
   const session = useLoadingSession()!;
   return <button onClick={() => {
      session.report({ progress: 35, label: "Entorno", complete: false, error: "Missing model" });
      session.report({ progress: 99, label: "Atmósfera", complete: false });
      session.report({ progress: 100, label: "Escenario listo", complete: true });
   }}>Simulate failure</button>;
}
it("renders the loading screen outside the scene and application layout", () => {
   const { container } = render(<LoadingSession onComplete={vi.fn()}><div>Scene</div></LoadingSession>);
   const overlay = screen.getByLabelText("Carga del escenario").closest(".scenario-loading-container")!;
   expect(overlay.parentElement).toBe(document.body);
   expect(container.contains(overlay)).toBe(false);
   expect(container.textContent).toBe("Scene");
});

it("restores a prepared scene without waiting for hologram departure and preserves live edits", async () => {
   vi.spyOn(sceneCache, "sceneCacheKey").mockResolvedValue("saved-scene");
   vi.spyOn(sceneCache, "isScenePrepared").mockReturnValue(true);
   const remember = vi.spyOn(sceneCache, "rememberPreparedScene").mockImplementation(() => undefined);
   const complete = vi.fn();
   function CachedReporter() {
      const session = useLoadingSession()!;
      return <button onClick={() => session.report({ progress: 100, label: "Listo", complete: true })}>{session.cached ? "Cached" : "Cold"}</button>;
   }
   const view = render(<LoadingSession cacheInput={{ id: "farm", tiles: 8 }} onComplete={complete}><CachedReporter /></LoadingSession>);
   await screen.findByText("Cached");
   expect(screen.queryByLabelText("Carga del escenario")).toBeNull();
   fireEvent.click(screen.getByText("Cached"));
   await waitFor(() => expect(complete).toHaveBeenCalledOnce());
   expect(remember).toHaveBeenCalledWith("saved-scene");
   view.rerender(<LoadingSession cacheInput={{ id: "farm", tiles: 10 }} onComplete={complete}><CachedReporter /></LoadingSession>);
   expect(complete).toHaveBeenCalledOnce();
   expect(sceneCache.sceneCacheKey).toHaveBeenCalledOnce();
});

it("waits for persistent records before choosing the reload path", async () => {
   let hydrate: () => void;
   vi.spyOn(sceneCache, "initializeSceneCache").mockReturnValue(new Promise<void>(resolve => { hydrate = resolve; }));
   const key = vi.spyOn(sceneCache, "sceneCacheKey").mockResolvedValue("delayed-scene");
   vi.spyOn(sceneCache, "isScenePrepared").mockReturnValue(true);
   render(<LoadingSession cacheInput={{ id: "farm" }} onComplete={vi.fn()}><div>Restored scene</div></LoadingSession>);
   expect(key).not.toHaveBeenCalled();
   expect(screen.queryByText("Restored scene")).toBeNull();
   hydrate!();
   await screen.findByText("Restored scene");
   expect(key).toHaveBeenCalledOnce();
   expect(screen.queryByLabelText("Carga del escenario")).toBeNull();
});

it("shows only the scan in the compact loader and completes without waiting for the hologram", async () => {
   function Scene() {
      const hologram = useContext(LoadingHologramContext);
      expect(hologram?.finishing).not.toBe(true);
      const session = useLoadingSession()!;
      return <button onClick={() => session.report({ progress: 100, label: "Listo", complete: true })}>Finish</button>;
   }
   const complete = vi.fn();
   render(<LoadingSession label="Cargando escena" accent="#8bcaff" onComplete={complete}><Scene /></LoadingSession>);
   const card = screen.getByLabelText("Carga del escenario");
   expect(card.closest<HTMLElement>("[data-compact]")?.style.getPropertyValue("--loading-accent")).toBe("#8bcaff");
   expect(screen.getByText("Cargando escena")).toBeTruthy();
   expect(screen.getByRole("progressbar")).toBeTruthy();
   expect(card.querySelector("canvas")).toBeTruthy();
   fireEvent.click(screen.getByText("Finish"));
   expect(complete).toHaveBeenCalledOnce();
   expect(screen.queryByRole("status", { name: "INICIANDO..." })).toBeNull();
   await waitFor(() => expect(screen.queryByLabelText("Carga del escenario")).toBeNull());
});

it("keeps the loader until the departure animation finishes and dismisses only once", async () => {
   function Stages() {
      const session = useLoadingSession()!;
      const hologram = useContext(LoadingHologramContext)!;
      return <><button onClick={() => hologram.onFinished?.()}>End jump</button><button onClick={() => session.report({ progress: 45, label: "Entidades", complete: false, tasks: [
         { id: "terrain", label: "Terreno", state: "complete" }, { id: "entities", label: "Entidades", state: "active" },
      ] })}>Advance</button><button onClick={() => session.report({ progress: 100, label: "Listo", complete: true })}>Finish</button></>;
   }
   const complete = vi.fn();
   const finishing = vi.fn();
   render(<LoadingSession onComplete={complete} onFinishing={finishing}><Stages /></LoadingSession>);
   fireEvent.click(screen.getByText("End jump"));
   expect(complete).not.toHaveBeenCalled();
   fireEvent.click(screen.getByText("Advance"));
   expect(screen.getByLabelText("Completado")).toBeTruthy();
   await waitFor(() => expect(screen.getAllByLabelText("Cargando")).toHaveLength(1));
   expect(screen.getByRole("img").getAttribute("aria-label")).toContain("45%");
   fireEvent.click(screen.getByText("Finish"));
   expect(finishing).toHaveBeenCalledOnce();
   expect(screen.getByRole("status", { name: "INICIANDO..." })).toBeTruthy();
   expect(screen.queryByRole("progressbar")).toBeNull();
   expect(complete).not.toHaveBeenCalled();
   // Reporting completion starts the animation; it must not dismiss the overlay.
   fireEvent.click(screen.getByText("End jump"));
   fireEvent.click(screen.getByText("End jump"));
   await waitFor(() => expect(complete).toHaveBeenCalledOnce(), { timeout: 3000 });
   await waitFor(() => expect(screen.queryByLabelText("Carga del escenario")).toBeNull(), { timeout: 3000 });
   expect(screen.queryByRole("img")).toBeNull();
   expect(complete).toHaveBeenCalledOnce();

});

it("advances the displayed bar every 750 ms without reporting progress or completing the load", () => {
   vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
   let now = 0;
   vi.spyOn(performance, "now").mockImplementation(() => now);
   const complete = vi.fn(), reported = vi.fn();
   const milestone = { progress: 97, label: "Entorno", complete: false };
   function Scene() {
      const session = useLoadingSession()!;
      return <>
         <button onClick={() => session.report(milestone)}>Milestone</button>
         <button onClick={() => session.report({ progress: 100, label: "Listo", complete: true })}>Finish</button>
      </>;
   }
   render(<LoadingSession label="Cargando escena" onProgress={reported} onComplete={complete}><Scene /></LoadingSession>);
   const bar = screen.getByRole("progressbar");
   const tick = (milliseconds: number, elapsed = milliseconds) => act(() => {
      now += elapsed;
      vi.advanceTimersByTime(milliseconds);
   });
   expect(bar.getAttribute("aria-valuenow")).toBe("1");
   tick(749);
   expect(bar.getAttribute("aria-valuenow")).toBe("1");
   tick(1);
   expect(bar.getAttribute("aria-valuenow")).toBe("2");
   tick(750, 3000);
   expect(bar.getAttribute("aria-valuenow")).toBe("6");
   fireEvent.click(screen.getByText("Milestone"));
   expect(bar.getAttribute("aria-valuenow")).toBe("97");
   tick(750);
   expect(bar.getAttribute("aria-valuenow")).toBe("98");
   tick(2250);
   expect(bar.getAttribute("aria-valuenow")).toBe("99");
   expect(reported).toHaveBeenCalledTimes(2);
   expect(reported).toHaveBeenLastCalledWith(milestone);
   expect(complete).not.toHaveBeenCalled();
   fireEvent.click(screen.getByText("Finish"));
   expect(complete).toHaveBeenCalledOnce();
});
it("keeps a failed load visible when late async work tries to finish it", () => {
   vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
   const complete = vi.fn();
   render(<LoadingSession onComplete={complete}><Reporter /></LoadingSession>);
   fireEvent.click(screen.getByText("Simulate failure"));
   act(() => { vi.advanceTimersByTime(2250); });
   expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("35");
   expect(screen.getByText("Missing model")).toBeTruthy();
   expect(screen.getByRole("button", { name: "Reintentar carga" })).toBeTruthy();
   expect(complete).not.toHaveBeenCalled();
});

it("shows passive progress in the introduction while the terrain still reports zero", () => {
   const terrain = { ...INITIAL, label: "Terreno" };
   const view = render(<IntroductionLoadingStatus active snapshot={terrain} progress={1} />);
   expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
   expect(screen.getByText("Terreno")).toBeTruthy();
   view.rerender(<IntroductionLoadingStatus active snapshot={terrain} progress={2} />);
   expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("2");
   expect(screen.getByText("2%")).toBeTruthy();
});
