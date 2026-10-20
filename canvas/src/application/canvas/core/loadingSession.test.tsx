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
