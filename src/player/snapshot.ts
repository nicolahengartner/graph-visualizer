import type { Step } from "../model/events";
import type { EdgeId, NodeId } from "../model/graph";

export type NodeState = "discovered" | "visited";
export type EdgeState = "selected" | "rejected";
export type LabelValue = number | string | null;

/** What the graph looks like after a number of steps. */
export interface Snapshot {
  readonly nodes: ReadonlyMap<NodeId, NodeState>;
  readonly edges: ReadonlyMap<EdgeId, EdgeState>;
  readonly labels: ReadonlyMap<NodeId, LabelValue>;
  /** Edges considered in the latest step only. */
  readonly considered: ReadonlySet<EdgeId>;
  /** Nodes visited in the latest step only (highlighted as "current"). */
  readonly active: ReadonlySet<NodeId>;
}

export const EMPTY_SNAPSHOT: Snapshot = {
  nodes: new Map(),
  edges: new Map(),
  labels: new Map(),
  considered: new Set(),
  active: new Set(),
};

/**
 * Applies the steps one after another. Result[i] is the state after i steps,
 * so result[0] is the empty start state and the array has steps.length + 1
 * entries. Precomputing every state makes stepping backwards trivial.
 */
export function buildSnapshots(steps: Step[]): Snapshot[] {
  const snapshots: Snapshot[] = [EMPTY_SNAPSHOT];
  let previous = EMPTY_SNAPSHOT;

  for (const step of steps) {
    const nodes = new Map(previous.nodes);
    const edges = new Map(previous.edges);
    const labels = new Map(previous.labels);
    const considered = new Set<EdgeId>();
    const active = new Set<NodeId>();

    for (const event of step) {
      switch (event.type) {
        case "discover":
          nodes.set(event.node, "discovered");
          break;
        case "visit":
          nodes.set(event.node, "visited");
          active.add(event.node);
          break;
        case "set_label":
          labels.set(event.node, event.value);
          break;
        case "consider":
          considered.add(event.edge);
          break;
        case "select_edge":
          edges.set(event.edge, "selected");
          break;
        case "deselect_edge":
          edges.delete(event.edge);
          break;
        case "reject_edge":
          edges.set(event.edge, "rejected");
          break;
      }
    }

    previous = { nodes, edges, labels, considered, active };
    snapshots.push(previous);
  }
  return snapshots;
}
