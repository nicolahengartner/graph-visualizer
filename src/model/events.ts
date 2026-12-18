/**
 * TypeScript mirror of python/algorithms/events.py and runner.py.
 * Keep both sides in sync (see CLAUDE.md, "Event-Format").
 */
import type { EdgeId, NodeId } from "./graph";

interface BaseEvent {
  note?: string;
}

export interface DiscoverEvent extends BaseEvent {
  type: "discover";
  node: NodeId;
}

export interface VisitEvent extends BaseEvent {
  type: "visit";
  node: NodeId;
}

export interface SetLabelEvent extends BaseEvent {
  type: "set_label";
  node: NodeId;
  /** null means infinity. */
  value: number | string | null;
}

export interface EdgeEvent extends BaseEvent {
  type: "consider" | "select_edge" | "deselect_edge" | "reject_edge";
  edge: EdgeId;
}

export type AlgorithmEvent = DiscoverEvent | VisitEvent | SetLabelEvent | EdgeEvent;

/** One animation step: one or more events applied together. */
export type Step = AlgorithmEvent[];

export type RunResult =
  | { ok: true; steps: Step[] }
  | { ok: false; error: string; traceback?: string };

/** Metadata from python/algorithms/registry.py. */
export interface AlgorithmInfo {
  id: string;
  name: string;
  needsStart: boolean;
  supportsDirected: boolean;
}

/**
 * One-line description of an event, for the log.
 * `edgeName` turns an edge id into something readable, e.g. "2–5".
 */
export function describeEvent(event: AlgorithmEvent, edgeName: (id: EdgeId) => string = (id) => `#${id}`): string {
  switch (event.type) {
    case "discover":
    case "visit":
      return `${event.type} ${event.node}`;
    case "set_label":
      return `label ${event.node} = ${formatLabel(event.value)}`;
    case "consider":
    case "select_edge":
    case "deselect_edge":
    case "reject_edge":
      return `${event.type.replace("_edge", "")} edge ${edgeName(event.edge)}`;
  }
}

export function formatLabel(value: number | string | null): string {
  if (value === null) return "∞";
  if (typeof value === "number" && !Number.isInteger(value)) return String(Math.round(value * 100) / 100);
  return String(value);
}
