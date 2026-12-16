import "./styles/main.css";
import { Editor } from "./editor/editor";
import { WeightEditor } from "./editor/weightEditor";
import { Graph } from "./model/graph";
import { autoSave, loadSavedGraph } from "./model/storage";
import { SvgRenderer } from "./render/svgRenderer";
import { byId } from "./ui/dom";
import { bindGeneratorControls } from "./ui/generatorControls";
import { bindGraphControls } from "./ui/graphControls";

const svg = byId<SVGSVGElement>("canvas");
const canvasWrap = byId("canvas-wrap");
const hint = byId("canvas-hint");

const graph = new Graph();
const saved = loadSavedGraph();
if (saved) {
  try {
    graph.load(saved);
  } catch {
    // Ignore an unreadable saved graph and start empty.
  }
}

const renderer = new SvgRenderer(svg);

// Batch all redraws into one per animation frame.
let frameRequested = false;
function requestRender(): void {
  if (frameRequested) return;
  frameRequested = true;
  requestAnimationFrame(() => {
    frameRequested = false;
    renderer.render(graph, editor.view);
    hint.hidden = graph.nodeCount > 0;
  });
}

const editor = new Editor({
  graph,
  svg,
  weightEditor: new WeightEditor(canvasWrap),
  labelPosition: (id) => renderer.edgeLabelPosition(id),
  requestRender,
});

graph.subscribe(requestRender);
autoSave(graph);
bindGraphControls(graph);
bindGeneratorControls(graph, svg);
requestRender();
