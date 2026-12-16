# Graph Algorithm Visualizer

Build a graph with your mouse and watch graph algorithms run step by step.
The algorithms are written in Python and run directly in the browser via
[Pyodide](https://pyodide.org). There is no server.

**[Live demo →](https://nicolahengartner.github.io/graph-visualizer/)**

![BFS halfway through: discovered nodes in yellow, visited nodes in green, the BFS tree in blue, hop distances below the nodes](docs/screenshot.png)

## Features

- **Graph editor:** click to add a node, drag from node to node to add an edge,
  Shift + drag to move, double-click an edge to set its weight, Del or right-click to delete
- **Random graphs** with adjustable size and density, optionally guaranteed to be connected
- **Directed / undirected** and **weighted / unweighted** graphs
- **Playback:** play/pause, step forward and back, reset, speed from 0.5 to 100 steps per second,
  keyboard shortcuts (Space, ←, →, Home, End)
- **Event log:** every step with an explanation; click a step to jump to it
- **Helpful errors:** Python exceptions are shown with their traceback, and runs that never
  finish are stopped after 10 seconds

## Algorithms

| Algorithm | Status |
|---|---|
| Breadth-first search (BFS) | ✅ |
| Depth-first search (DFS) | planned |
| Dijkstra | planned |
| Prim | planned |
| Kruskal | planned |
| Borůvka | planned |
| Floyd–Warshall | planned |

## How it works

```mermaid
flowchart LR
    A[Graph editor<br/>TypeScript] -- graph as JSON --> B[Web Worker<br/>Pyodide]
    B -- runs --> C[Python generator<br/>yields events]
    C -- list of steps as JSON --> D[Player<br/>snapshot per step]
    D --> E[SVG renderer]
```

An algorithm is a Python **generator**. Instead of drawing anything, it `yield`s an event
whenever something interesting happens:

```python
def bfs(graph: Graph, start: int) -> Iterator[Event | list[Event]]:
    distance = {start: 0}
    queue = deque([start])
    yield [discover(start), set_label(start, 0)]

    while queue:
        u = queue.popleft()
        yield visit(u)
        for v, edge in graph.neighbors(u):
            yield consider(edge)
            if v not in distance:
                distance[v] = distance[u] + 1
                queue.append(v)
                # A list of events is shown as one animation step.
                yield [select_edge(edge), discover(v), set_label(v, distance[v])]
```

Pyodide runs the generator to completion in a Web Worker, so the page stays responsive and a
stuck algorithm can be stopped. Each event is validated against the graph, and the resulting
list of steps is sent back as JSON. The frontend turns it into one snapshot per step, which
makes stepping backwards as cheap as stepping forwards.

| Event | Meaning |
|---|---|
| `discover(node)` | node enters the frontier (queue, stack, heap) |
| `visit(node)` | node is processed |
| `consider(edge)` | edge is being checked (highlighted for one step) |
| `select_edge(edge)` / `deselect_edge(edge)` | edge joins / leaves the result (tree, MST, paths) |
| `reject_edge(edge)` | edge is discarded (e.g. it would close a cycle) |
| `set_label(node, value)` | value shown next to the node, e.g. a distance (`None` = ∞) |

## Tech stack

- **TypeScript + [Vite](https://vite.dev)**, no UI framework: the app has only a handful of
  controls, and the interesting part is the canvas
- **Hand-written SVG renderer:** every node and edge is a DOM element, so mouse interaction
  and CSS transitions come for free
- **Python 3.14 via Pyodide** in a Web Worker
- **Vitest** and **pytest**; GitHub Actions runs both and deploys to GitHub Pages

## Project structure

```
python/algorithms/   algorithms (generators) + graph, events, runner, registry
python/tests/        pytest
src/model/           graph model, event types
src/editor/          mouse and keyboard editing
src/render/          SVG renderer
src/player/          snapshots and playback
src/python/          Pyodide worker and bridge
src/generator/       random graphs
src/ui/              panels, event log
```

## Development

Requires Node.js and Python 3.14.

```sh
npm install
npm run dev          # http://localhost:5173/graph-visualizer/
npm test             # Vitest
npm run build        # type check + production build

python -m venv .venv
.venv/Scripts/pip install -r python/requirements-dev.txt   # Windows (macOS/Linux: .venv/bin/pip)
.venv/Scripts/python -m pytest
```

To add an algorithm, write a generator in `python/algorithms/`, register it in
`python/algorithms/registry.py` and add a test in `python/tests/`. The page picks it up
automatically.
