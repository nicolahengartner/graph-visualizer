import type { AlgorithmInfo, RunResult, Step } from "../model/events";
import type { Graph } from "../model/graph";
import type { PythonBridge, PythonStatus } from "../python/bridge";
import { byId } from "./dom";
import type { EventLog } from "./eventLog";

/**
 * The "Algorithm" panel: algorithm and start node selection, and the Run button.
 * Successful runs are handed to `onSteps` (the player).
 */
export class AlgorithmControls {
  private readonly select = byId<HTMLSelectElement>("algorithm-select");
  private readonly startField = byId("start-field");
  private readonly startSelect = byId<HTMLSelectElement>("start-select");
  private readonly runButton = byId<HTMLButtonElement>("btn-run");
  private readonly hint = byId("algorithm-hint");
  private algorithms: AlgorithmInfo[] = [];
  private status: PythonStatus = { state: "loading" };
  /** Increases with every structural change, to detect edits during a run. */
  private graphVersion = 0;

  constructor(
    private readonly graph: Graph,
    private readonly bridge: PythonBridge,
    private readonly log: EventLog,
    private readonly onSteps: (steps: Step[]) => void,
  ) {
    this.select.addEventListener("change", () => this.update());
    this.runButton.addEventListener("click", () => void this.run());
    graph.subscribe((change) => {
      if (change === "structure") this.graphVersion++;
      this.updateStartOptions();
    });
    this.updateStartOptions();
  }

  /** Called by the bridge whenever the Python status changes. */
  setStatus(status: PythonStatus): void {
    this.status = status;
    if (status.state === "ready" && this.algorithms.length === 0) {
      this.algorithms = status.algorithms;
      this.select.replaceChildren(
        ...status.algorithms.map((a) => {
          const option = document.createElement("option");
          option.value = a.id;
          option.textContent = a.name;
          return option;
        }),
      );
    }
    if (status.state === "error") {
      // E.g. a syntax error in an algorithm file: show the traceback as code.
      this.log.showError("Python could not start. Fix the error and reload the page.", status.message);
    }
    this.update();
  }

  private get selected(): AlgorithmInfo | undefined {
    return this.algorithms.find((a) => a.id === this.select.value);
  }

  private update(): void {
    const ready = this.status.state === "ready";
    const algorithm = this.selected;
    const blocked = algorithm !== undefined && !algorithm.supportsDirected && this.graph.directed;

    this.select.disabled = !ready || this.algorithms.length === 0;
    this.startField.hidden = !(algorithm?.needsStart ?? true);
    this.startSelect.disabled = !ready || this.graph.nodeCount === 0;
    this.runButton.disabled = !ready || !algorithm || blocked;
    this.runButton.textContent = this.status.state === "running" ? "Running…" : "Run";
    this.hint.hidden = !blocked;
    this.hint.textContent = blocked ? `${algorithm.name} needs an undirected graph. Turn off "Directed".` : "";
  }

  /** Keeps the start node list in sync with the graph, preserving the choice if possible. */
  private updateStartOptions(): void {
    const previous = this.startSelect.value;
    const ids = this.graph.nodes.map((n) => String(n.id));
    const current = [...this.startSelect.options].map((o) => o.value);
    if (ids.join() !== current.join()) {
      this.startSelect.replaceChildren(
        ...ids.map((id) => {
          const option = document.createElement("option");
          option.value = id;
          option.textContent = `Node ${id}`;
          return option;
        }),
      );
      this.startSelect.value = ids.includes(previous) ? previous : (ids[0] ?? "");
    }
    this.update();
  }

  /** "2–5" for undirected, "2→5" for directed edges. */
  private edgeName(id: number): string {
    const edge = this.graph.getEdge(id);
    if (!edge) return `#${id}`;
    return `${edge.source}${this.graph.directed ? "→" : "–"}${edge.target}`;
  }

  private async run(): Promise<void> {
    const algorithm = this.selected;
    if (!algorithm) return;
    if (this.graph.nodeCount === 0) {
      this.log.showMessage("The graph is empty. Click on the canvas to add nodes.");
      return;
    }

    const start = algorithm.needsStart ? Number(this.startSelect.value) : null;
    this.log.showMessage(`Running ${algorithm.name}…`);
    const version = this.graphVersion;
    const result: RunResult = await this.bridge.run(algorithm.id, this.graph.toJSON(), start);
    if (version !== this.graphVersion) {
      this.log.showMessage("The graph changed while the algorithm was running. Run it again.");
      return;
    }
    if (result.ok) {
      this.log.showSteps(algorithm.name, result.steps, (id) => this.edgeName(id));
      this.onSteps(result.steps);
    } else {
      this.log.showError(result.error, result.traceback);
    }
  }
}
