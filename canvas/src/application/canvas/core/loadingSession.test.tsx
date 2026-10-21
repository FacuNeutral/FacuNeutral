// @vitest-environment jsdom
import { waitFor, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useContext } from "react";
import { LoadingHologramContext } from "./LoadingHologram";
import { afterEach, expect, it, vi } from "vitest";
import { LoadingSession } from "./loadingSession";
import { useLoadingSession } from "./loadingContext";

afterEach(cleanup);
function Reporter() {
   const session = useLoadingSession()!;
   return <button onClick={() => {
      session.report({ progress: 35, label: "Entorno", complete: false, error: "Missing model" });
      session.report({ progress: 99, label: "Atmósfera", complete: false });
      session.report({ progress: 100, label: "Escenario listo", complete: true });
   }}>Simulate failure</button>;
}
it("keeps a failed load visible when late async work tries to finish it", () => {
   const complete = vi.fn();
   render(<LoadingSession onComplete={complete}><Reporter /></LoadingSession>);
   fireEvent.click(screen.getByText("Simulate failure"));
   expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("35");
   expect(screen.getByText("Missing model")).toBeTruthy();
   expect(screen.getByRole("button", { name: "Reintentar carga" })).toBeTruthy();
   expect(complete).not.toHaveBeenCalled();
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
   render(<LoadingSession onComplete={complete}><Stages /></LoadingSession>);
   fireEvent.click(screen.getByText("End jump"));
   expect(complete).not.toHaveBeenCalled();
   fireEvent.click(screen.getByText("Advance"));
   expect(screen.getByLabelText("Completado")).toBeTruthy();
   await waitFor(() => expect(screen.getAllByLabelText("Cargando")).toHaveLength(1));
   expect(screen.getByRole("img").getAttribute("aria-label")).toContain("45%");
   fireEvent.click(screen.getByText("Finish"));
   expect(screen.getByRole("status", { name: "INICIANDO..." })).toBeTruthy();
   expect(screen.queryByRole("progressbar")).toBeNull();
   expect(complete).not.toHaveBeenCalled();
   // Reporting completion starts the animation; it must not dismiss the overlay.
   fireEvent.click(screen.getByText("End jump"));
   fireEvent.click(screen.getByText("End jump"));
   expect(complete).toHaveBeenCalledOnce();
   await waitFor(() => expect(screen.queryByLabelText("Carga del escenario")).toBeNull(), { timeout: 3000 });
   expect(screen.queryByRole("img")).toBeNull();
   expect(complete).toHaveBeenCalledOnce();

});
