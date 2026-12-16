import type { SerializedGraph } from "../model/graph";
import type { AlgorithmInfo, RunResult } from "../model/events";
import type { FromWorker, ToWorker } from "./protocol";

export type PythonStatus =
  | { state: "loading" }
  | { state: "ready"; algorithms: AlgorithmInfo[]; pythonVersion: string }
  | { state: "running" }
  | { state: "error"; message: string };

/** A run longer than this is considered stuck (e.g. an infinite loop without yield). */
const DEFAULT_TIMEOUT_MS = 10_000;

interface PendingRun {
  requestId: number;
  resolve: (result: RunResult) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Main-thread side of the Python worker. Runs algorithms as promises and
 * restarts the worker if a run times out.
 */
export class PythonBridge {
  private worker: Worker | null = null;
  private ready: Promise<boolean> = Promise.resolve(false);
  private pending: PendingRun | null = null;
  private nextRequestId = 1;
  /** What the worker reported when it became ready; repeated after each run. */
  private readyStatus: PythonStatus | null = null;

  constructor(
    private readonly onStatus: (status: PythonStatus) => void,
    private readonly timeoutMs = DEFAULT_TIMEOUT_MS,
  ) {}

  /** Starts (or restarts) the worker. Loading Pyodide takes a few seconds. */
  start(): void {
    this.worker?.terminate();
    this.readyStatus = null;
    this.onStatus({ state: "loading" });

    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    this.worker = worker;

    this.ready = new Promise<boolean>((resolve) => {
      worker.addEventListener("message", (e: MessageEvent<FromWorker>) => {
        const message = e.data;
        switch (message.type) {
          case "ready":
            this.readyStatus = { state: "ready", algorithms: message.algorithms, pythonVersion: message.pythonVersion };
            this.onStatus(this.readyStatus);
            resolve(true);
            break;
          case "init-error":
            this.onStatus({ state: "error", message: message.message });
            resolve(false);
            break;
          case "result":
            this.finish(message.requestId, message.result);
            break;
        }
      });
      worker.addEventListener("error", (e) => {
        this.onStatus({ state: "error", message: e.message || "The Python worker crashed." });
        resolve(false);
      });
    });
  }

  /** Runs an algorithm. Never rejects: failures are returned as `{ ok: false }`. */
  async run(algorithm: string, graph: SerializedGraph, start: number | null): Promise<RunResult> {
    if (this.pending) return { ok: false, error: "Another algorithm is still running." };
    if (!(await this.ready) || !this.worker) {
      return { ok: false, error: "Python is not available. See the error above or reload the page." };
    }

    this.onStatus({ state: "running" });
    const requestId = this.nextRequestId++;
    return new Promise<RunResult>((resolve) => {
      const timer = setTimeout(() => this.timeOut(requestId), this.timeoutMs);
      this.pending = { requestId, resolve, timer };
      const message: ToWorker = { type: "run", requestId, algorithm, graph, start };
      this.worker!.postMessage(message);
    });
  }

  private finish(requestId: number, result: RunResult): void {
    const pending = this.pending;
    if (!pending || pending.requestId !== requestId) return;
    clearTimeout(pending.timer);
    this.pending = null;
    if (this.readyStatus) this.onStatus(this.readyStatus);
    pending.resolve(result);
  }

  private timeOut(requestId: number): void {
    const pending = this.pending;
    if (!pending || pending.requestId !== requestId) return;
    this.pending = null;
    pending.resolve({
      ok: false,
      error:
        `The algorithm did not finish within ${this.timeoutMs / 1000} s. ` +
        "Is there an infinite loop that never yields? Python is restarting.",
    });
    // A busy worker cannot be interrupted, only killed.
    this.start();
  }
}
