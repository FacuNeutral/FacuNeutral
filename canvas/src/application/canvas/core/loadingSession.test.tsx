// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

it("shows completed tasks and removes the entire loading illustration on completion", () => {
   function Stages() {
      const session = useLoadingSession()!;
      return <><button onClick={() => session.report({ progress: 45, label: "Entidades", complete: false, tasks: [
         { id: "terrain", label: "Terreno", state: "complete" }, { id: "entities", label: "Entidades", state: "active" },
      ] })}>Advance</button><button onClick={() => session.report({ progress: 100, label: "Listo", complete: true })}>Finish</button></>;
   }
   const complete = vi.fn();
   render(<LoadingSession onComplete={complete}><Stages /></LoadingSession>);
   fireEvent.click(screen.getByText("Advance"));
   expect(screen.getByLabelText("Completado")).toBeTruthy();
   expect(screen.getByLabelText("Cargando")).toBeTruthy();
   expect(screen.getByRole("img").getAttribute("aria-label")).toContain("45%");
   fireEvent.click(screen.getByText("Finish"));
   expect(screen.queryByLabelText("Carga del escenario")).toBeNull();
   expect(screen.queryByRole("img")).toBeNull();
   expect(complete).toHaveBeenCalledOnce();
});
