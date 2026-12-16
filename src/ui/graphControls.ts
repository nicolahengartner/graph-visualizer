import type { Graph } from "../model/graph";
import { byId } from "./dom";

/** Wires the "Directed" and "Weighted" switches to the graph, in both directions. */
export function bindGraphControls(graph: Graph): void {
  const directed = byId<HTMLInputElement>("toggle-directed");
  const weighted = byId<HTMLInputElement>("toggle-weighted");

  directed.disabled = false;
  weighted.disabled = false;

  directed.addEventListener("change", () => graph.setDirected(directed.checked));
  weighted.addEventListener("change", () => graph.setWeighted(weighted.checked));

  const sync = (): void => {
    directed.checked = graph.directed;
    weighted.checked = graph.weighted;
  };
  graph.subscribe(sync);
  sync();
}
