import type { PythonStatus } from "../python/bridge";
import { byId } from "./dom";

const badge = (): HTMLElement => byId("status");
const text = (): HTMLElement => byId("status-text");

/** Shows the Python status in the top bar. */
export function showPythonStatus(status: PythonStatus): void {
  badge().dataset.state = status.state;
  badge().title = status.state === "error" ? status.message : "";
  text().textContent = {
    loading: "Loading Python…",
    ready: status.state === "ready" ? `Python ${status.pythonVersion}` : "",
    running: "Running…",
    error: "Python error",
  }[status.state];
}
