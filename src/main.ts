import "./styles/main.css";
import { Editor } from "./editor/editor";
import { WeightEditor } from "./editor/weightEditor";
import { generateRandomGraph, seededRandom } from "./generator/random";
import { Graph } from "./model/graph";
import { autoSave, loadSavedGraph } from "./model/storage";
import { Player, type PlayerState } from "./player/player";
import { PythonBridge } from "./python/bridge";
import { SvgRenderer } from "./render/svgRenderer";
import { AlgorithmControls } from "./ui/algorithmControls";
import { byId } from "./ui/dom";
import { EventLog } from "./ui/eventLog";
import { bindGeneratorControls } from "./ui/generatorControls";
import { bindGraphControls } from "./ui/graphControls";
import { PlaybackControls } from "./ui/playbackControls";
import { showPythonStatus } from "./ui/statusBadge";

const svg = byId<SVGSVGElement>("canvas");
const canvasWrap = byId("canvas-wrap");
const hint = byId("canvas-hint");
const playbackBanner = byId("playback-banner");

/** Seed of the example graph shown on the first visit. */
const DEMO_SEED = 2;

// ---------- Graph ----------

const graph = new Graph();
if (!restoreSavedGraph()) {
  // First visit: start with a small example instead of an empty canvas.
  const { width, height } = svg.getBoundingClientRect();
  graph.load(
    generateRandomGraph({
      nodeCount: 10,
      density: 0.3,
      directed: false,
      weighted: false,
      connected: true,
      width,
      height,
      random: seededRandom(DEMO_SEED),
    }),
  );
}
autoSave(graph);

function restoreSavedGraph(): boolean {
  const saved = loadSavedGraph();
  if (!saved) return false;
  try {
    graph.load(saved);
    return true;
  } catch {
    return false; // unreadable saved graph
  }
}

// ---------- Rendering ----------

const renderer = new SvgRenderer(svg);

// Batch all redraws into one per animation frame.
let frameRequested = false;
function requestRender(): void {
  if (frameRequested) return;
  frameRequested = true;
  requestAnimationFrame(() => {
    frameRequested = false;
    renderer.render(graph, editor.view, player.loaded ? player.state.snapshot : null);
    hint.hidden = graph.nodeCount > 0;
  });
}

// ---------- Editing ----------

const editor = new Editor({
  graph,
  svg,
  weightEditor: new WeightEditor(canvasWrap),
  labelPosition: (id) => renderer.edgeLabelPosition(id),
  requestRender,
});
bindGraphControls(graph);
bindGeneratorControls(graph, svg);

// ---------- Playback ----------

const log = new EventLog((stepCount) => {
  player.pause();
  player.seek(stepCount);
});

const player = new Player((state: PlayerState) => {
  const active = state.total > 0;
  editor.locked = active;
  playbackBanner.hidden = !active;
  playbackControls.update(state);
  log.highlight(state.index);
  requestRender();
});
const playbackControls = new PlaybackControls(player);
playbackControls.update(player.state);

/** Leaves playback mode, so the graph can be edited again. */
function stopPlayback(message: string): void {
  if (!player.loaded) return;
  player.unload();
  log.showMessage(message);
}

byId("btn-edit").addEventListener("click", () => stopPlayback("Edit the graph, then run an algorithm again."));

graph.subscribe((change) => {
  // Moving nodes keeps the run; any other change makes its steps invalid.
  if (change === "structure") stopPlayback("The graph changed. Run the algorithm again.");
  requestRender();
});

// ---------- Python ----------

// Pyodide loads in a worker in the background while the editor is usable.
const bridge = new PythonBridge((status) => {
  showPythonStatus(status);
  algorithmControls.setStatus(status);
});
const algorithmControls = new AlgorithmControls(graph, bridge, log, (steps) => {
  player.load(steps);
  player.play();
});
bridge.start();

requestRender();
