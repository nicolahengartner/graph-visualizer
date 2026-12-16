/** Messages between the main thread and the Python worker. */
import type { SerializedGraph } from "../model/graph";
import type { AlgorithmInfo, RunResult } from "../model/events";

export type ToWorker = {
  type: "run";
  requestId: number;
  algorithm: string;
  graph: SerializedGraph;
  start: number | null;
};

export type FromWorker =
  | { type: "ready"; algorithms: AlgorithmInfo[]; pythonVersion: string }
  | { type: "init-error"; message: string }
  | { type: "result"; requestId: number; result: RunResult };
