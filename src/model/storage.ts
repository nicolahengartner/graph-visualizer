import type { Graph, SerializedGraph } from "./graph";

const STORAGE_KEY = "graph-visualizer:graph:v1";
const SAVE_DELAY_MS = 300;

/** Returns the saved graph, or null if there is none or it is unreadable. */
export function loadSavedGraph(): SerializedGraph | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SerializedGraph) : null;
  } catch {
    return null;
  }
}

/**
 * Saves the graph to localStorage whenever it changes. Saves are debounced,
 * so dragging a node doesn't write on every frame.
 */
export function autoSave(graph: Graph): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  graph.subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(graph.toJSON()));
      } catch {
        // Storage full or disabled (e.g. private mode): persisting is optional.
      }
    }, SAVE_DELAY_MS);
  });
}
