import { generateRandomGraph } from "../generator/random";
import type { Graph } from "../model/graph";
import { byId } from "./dom";

/** Wires the random graph sliders and the "Random graph" / "Clear" buttons. */
export function bindGeneratorControls(graph: Graph, canvas: SVGSVGElement): void {
  const nodes = byId<HTMLInputElement>("random-nodes");
  const nodesValue = byId<HTMLOutputElement>("random-nodes-value");
  const density = byId<HTMLInputElement>("random-density");
  const densityValue = byId<HTMLOutputElement>("random-density-value");
  const connected = byId<HTMLInputElement>("toggle-connected");
  const randomButton = byId<HTMLButtonElement>("btn-random");
  const clearButton = byId<HTMLButtonElement>("btn-clear");

  for (const el of [nodes, density, connected, randomButton, clearButton]) el.disabled = false;

  const showValues = (): void => {
    nodesValue.value = nodes.value;
    densityValue.value = `${density.value}%`;
  };
  nodes.addEventListener("input", showValues);
  density.addEventListener("input", showValues);
  showValues();

  randomButton.addEventListener("click", () => {
    const { width, height } = canvas.getBoundingClientRect();
    graph.load(
      generateRandomGraph({
        nodeCount: Number(nodes.value),
        density: Number(density.value) / 100,
        directed: graph.directed,
        weighted: graph.weighted,
        connected: connected.checked,
        width,
        height,
      }),
    );
  });

  clearButton.addEventListener("click", () => graph.clear());
}
