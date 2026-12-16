/**
 * Web Worker that runs the Python algorithms with Pyodide.
 *
 * Running Python here instead of on the main thread keeps the page
 * responsive while Pyodide loads, and lets the main thread kill a run that
 * never ends (e.g. an infinite loop without yield).
 */
import type { PyodideAPI } from "pyodide";
import type { PyProxy } from "pyodide/ffi";
import type { FromWorker, ToWorker } from "./protocol";

// Keep in sync with the "pyodide" version in package.json (used for types only).
const PYODIDE_VERSION = "314.0.8";
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

/** Folder in Pyodide's virtual file system that holds the `algorithms` package. */
const PYTHON_HOME = "/home/pyodide";

// All Python sources of the package, bundled as text by Vite.
const sources = import.meta.glob<string>("../../python/algorithms/*.py", {
  query: "?raw",
  import: "default",
  eager: true,
});

function post(message: FromWorker): void {
  self.postMessage(message);
}

async function init(): Promise<PyodideAPI> {
  const { loadPyodide } = (await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)) as {
    loadPyodide: (options: { indexURL: string }) => Promise<PyodideAPI>;
  };
  const pyodide = await loadPyodide({ indexURL: PYODIDE_URL });

  pyodide.FS.mkdirTree(`${PYTHON_HOME}/algorithms`);
  for (const [path, source] of Object.entries(sources)) {
    const fileName = path.split("/").pop()!;
    pyodide.FS.writeFile(`${PYTHON_HOME}/algorithms/${fileName}`, source);
  }
  pyodide.runPython(`
import sys
if "${PYTHON_HOME}" not in sys.path:
    sys.path.insert(0, "${PYTHON_HOME}")
`);
  return pyodide;
}

/** Resolves to the Python module `algorithms.runner`, or null if loading failed. */
const ready: Promise<PyProxy | null> = init().then(
  (pyodide) => {
    // An error in a module (e.g. a syntax error in your algorithm) shows up here.
    try {
      const runner = pyodide.pyimport("algorithms.runner");
      const registry = pyodide.pyimport("algorithms.registry");
      const algorithms = JSON.parse(registry.algorithm_list() as string);
      registry.destroy();
      const pythonVersion = pyodide.runPython("import sys; sys.version.split()[0]") as string;
      post({ type: "ready", algorithms, pythonVersion });
      return runner;
    } catch (error) {
      post({ type: "init-error", message: String(error) });
      return null;
    }
  },
  (error: unknown) => {
    post({ type: "init-error", message: `Could not load Pyodide: ${String(error)}` });
    return null;
  },
);

self.addEventListener("message", async (e: MessageEvent<ToWorker>) => {
  const message = e.data;
  if (message.type !== "run") return;

  const runner = await ready;
  if (!runner) return;

  try {
    const json = runner.run(message.algorithm, JSON.stringify(message.graph), message.start) as string;
    post({ type: "result", requestId: message.requestId, result: JSON.parse(json) });
  } catch (error) {
    // runner.run never raises; this only happens if Pyodide itself breaks.
    post({
      type: "result",
      requestId: message.requestId,
      result: { ok: false, error: String(error) },
    });
  }
});
