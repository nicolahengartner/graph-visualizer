# Graph Algorithm Visualizer

Build a graph with your mouse and watch classic graph algorithms run step by step.
The algorithms are written in Python and run directly in the browser via
[Pyodide](https://pyodide.org). No server is involved.

> Work in progress.

## How it works

Each algorithm is a Python generator that yields an event at every step
("node visited", "edge considered", "distance updated", …). Pyodide runs the
generator to completion and hands the event list to the TypeScript frontend,
which replays it as an animation with play/pause and stepping in both directions.

## Tech stack

- TypeScript + [Vite](https://vite.dev), no UI framework
- Hand-written SVG renderer
- Python 3.14 via Pyodide (in a Web Worker)
- Vitest and pytest, deployed to GitHub Pages via GitHub Actions

## Development

```sh
npm install
npm run dev

python -m venv .venv
.venv/Scripts/pip install -r python/requirements-dev.txt   # Windows
.venv/Scripts/python -m pytest
```
