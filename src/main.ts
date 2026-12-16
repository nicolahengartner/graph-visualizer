import "./styles/main.css";
import { Editor } from "./editor/editor";
import { WeightEditor } from "./editor/weightEditor";
import { Graph } from "./model/graph";
import { autoSave, loadSavedGraph } from "./model/storage";
import { PythonBridge } from "./python/bridge";
import { SvgRenderer } from "./render/svgRenderer";
import { AlgorithmControls } from "./ui/algorithmControls";
import { byId } from "./ui/dom";
import { EventLog } from "./ui/eventLog";
import { bindGeneratorControls } from "./ui/generatorControls";
import { bindGraphControls } from "./ui/graphControls";
import { showPythonStatus } from "./ui/statusBadge";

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

// Python: Pyodide loads in a worker in the background while the editor is usable.
const bridge = new PythonBridge((status) => {
  showPythonStatus(status);
  algorithmControls.setStatus(status);
});
const algorithmControls = new AlgorithmControls(graph, bridge, new EventLog());
bridge.start();
