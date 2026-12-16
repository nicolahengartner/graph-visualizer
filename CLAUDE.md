# Graph Algorithm Visualizer

Statische Website (GitHub Pages), die Graph-Algorithmen Schritt für Schritt animiert.
Die Algorithmen sind in Python geschrieben und laufen über Pyodide im Browser.
Portfolio-Projekt: Struktur, Code-Qualität und Design sind wichtig.

## Arbeitsteilung (verbindlich)

- **Nicola schreibt die Algorithmen selbst**: DFS, Dijkstra, Prim, Kruskal, Borůvka, Floyd-Warshall.
  Nicola lernt Python und kann Java gut.
- **Claude schreibt diese Algorithmen nicht**, auch nicht teilweise und auch nicht als "Beispiel".
  Erlaubt sind:
  - Hinweise und Leitfragen (Datenstrukturen, Python-Idiome, Vergleiche zu Java)
  - Code-Reviews von Nicolas Code (Korrektheit, Event-Reihenfolge, Pythonic Style)
  - Erklären von Fehlermeldungen und Tests
  - Hilfe bei Tests, ohne die Algorithmus-Logik vorwegzunehmen
- **Claude baut**: Projektstruktur, Frontend, Pyodide-Anbindung, Infrastruktur in Python
  (`graph.py`, `events.py`, `runner.py`, `registry.py`, Test-Helfer) und **BFS als Referenz**.
- Braucht ein Algorithmus neue Frontend-Features (z.B. Matrix-Ansicht für Floyd-Warshall,
  Komponenten-Farben für Borůvka), baut Claude diese.

## Konventionen

- Oberfläche, Code, Kommentare, Commit-Messages: **Englisch**.
- Gespräche und diese Datei: Deutsch.
- Python 3.14 (lokal und in Pyodide 314.x).
- Kein UI-Framework: Vanilla TypeScript, SVG direkt gerendert.
- Alle Farben kommen aus `src/styles/theme.css` (CSS-Variablen).

## Befehle

```sh
npm run dev        # Dev-Server: http://localhost:5173/graph-visualizer/
npm run build      # Type-Check + statischer Build nach dist/
npm test           # Vitest (TypeScript)
npm run typecheck  # nur tsc

# Python (einmalig: python -m venv .venv && .venv\Scripts\pip install -r python/requirements-dev.txt)
.venv\Scripts\python -m pytest
```

Push auf `main` → GitHub Action testet (pytest, vitest), baut und deployt auf GitHub Pages.

## Struktur

```
python/algorithms/   Algorithmen als Generatoren + Infrastruktur
python/tests/        pytest
src/model/           Graph-Datenmodell, Event-Typen (Spiegel von events.py)
src/editor/          Mausbedienung
src/render/          SVG-Renderer
src/player/          Zeitleiste, Snapshots, Abspielen
src/python/          Pyodide im Web Worker + Bridge
src/generator/       Zufallsgraph
src/ui/              Bedienelemente, Log
src/styles/          Theme + Layout
```

## Event-Format (Vertrag zwischen Python und Frontend)

### Eingabe

Ein Algorithmus ist eine Generator-Funktion:

```python
def bfs(graph: Graph, start: int) -> Iterator[Event | list[Event]]: ...   # mit Startknoten
def kruskal(graph: Graph) -> Iterator[Event | list[Event]]: ...           # ohne Startknoten
```

`Graph` (aus `algorithms/graph.py`, nur lesen):
- `graph.nodes`: Knoten-IDs (`int`), sortiert
- `graph.edges`: alle `Edge(id, u, v, weight)`, sortiert nach id
- `graph.neighbors(u)`: Liste von `(v, edge)`, sortiert nach `v`
- `graph.edge(id)`, `graph.has_node(n)`, `graph.has_edge(id)`, `edge.other(n)`
- `graph.directed`, `graph.weighted`: `bool`. Ungewichtet heisst, alle Gewichte sind `1`.

Ungerichtete Kanten erscheinen in `neighbors` auf beiden Seiten als **dasselbe `Edge`-Objekt
(gleiche id)**.

### Ausgabe

Jedes Event ist ein `dict` mit `"type"`. Dafür gibt es Funktionen in `algorithms/events.py`
(z.B. `yield visit(u)`). Jede nimmt optional `note=` (Erklärung im Log). Kanten dürfen als
`Edge` oder als id übergeben werden.

**Schritte:** Ein geyieldetes Event ist ein Animationsschritt. Eine geyieldete **Liste** von Events
ist **ein** Schritt, z.B. `yield [select_edge(e), discover(v), set_label(v, d)]`.

| type | Felder | Bedeutung / Darstellung |
|---|---|---|
| `discover` | `node` | Knoten entdeckt, liegt in Queue/Stack/Heap (Frontier) |
| `visit` | `node` | Knoten wird verarbeitet bzw. abgeschlossen |
| `consider` | `edge` | Kante wird geprüft. Nur **in diesem Schritt** hervorgehoben |
| `select_edge` | `edge` | Kante gehört zum Ergebnis (Suchbaum, MST, Kürzeste-Wege-Baum) |
| `deselect_edge` | `edge` | Kante fliegt wieder raus (z.B. Dijkstra findet besseren Vorgänger) |
| `reject_edge` | `edge` | Kante verworfen (z.B. Kruskal: würde Zyklus bilden) |
| `set_label` | `node`, `value` | Wert am Knoten (Zahl, String oder `None` = ∞) |

Reserviert (folgt mit dem jeweiligen Algorithmus):
- `set_group` (`node`, `group`): Komponenten einfärben (Borůvka, Kruskal)
- `matrix_init` / `matrix_update` (`i`, `j`, `value`): Matrix-Ansicht (Floyd-Warshall)

### Regeln

- Events beschreiben **Änderungen**. Das Frontend berechnet daraus einen Snapshot pro Schritt
  (deshalb ist "Schritt zurück" trivial).
- Unendlich immer als `None`, **nie** `float('inf')` (wird zu `Infinity`, das ist kein gültiges JSON).
- `runner.run(id, graph_json, start)` liefert `{"ok": true, "steps": [[event, ...], ...]}` oder
  `{"ok": false, "error": "...", "traceback": "..."}` (Traceback beginnt im Algorithmus).
- Jedes Event wird validiert (Typ, Felder, Knoten/Kante existiert). Fehler nennen den Schritt.
- Schutz: max. 20'000 Events (`MAX_EVENTS`), im Browser zusätzlich ein Timeout.

### Neuen Algorithmus hinzufügen

1. `python/algorithms/<name>.py`: Generator-Funktion (Vorlage: `bfs.py`)
2. In `registry.py` importieren und `Algorithm(...)` eintragen
   (`needs_start`, `supports_directed=False` für MST-Algorithmen)
3. `python/tests/test_<name>.py` mit den Helfern aus `tests/helpers.py`
   (`make_graph`, `run_steps`, `flatten`, `visited_nodes`, `final_labels`, `selected_edges`, ...)
4. `.venv\Scripts\python -m pytest`
5. In `README.md` die Status-Tabelle der Algorithmen aktualisieren
6. Im Browser testen: `npm run dev`. Beim Speichern einer `.py`-Datei lädt die Seite neu
   (der Graph bleibt dank localStorage erhalten). Syntaxfehler erscheinen im Event-Log.

### Pyodide

- Läuft in einem Web Worker (`src/python/worker.ts`), geladen vom jsDelivr-CDN.
  Version `314.0.8` (Python 3.14), muss mit `package.json` übereinstimmen (dort nur für Typen).
- Die `.py`-Dateien aus `python/algorithms/` bündelt Vite als Text in den Worker; der Worker
  schreibt sie nach `/home/pyodide/algorithms/` ins virtuelle Dateisystem.
- `src/python/bridge.ts`: Timeout 10 s, danach wird der Worker neu gestartet.

## Phasen

- [x] 0: Setup (Vite, Layout, GitHub Action, pytest, CLAUDE.md)
- [x] 1: Graph-Modell, SVG-Renderer, Editor (Maus), Schalter gerichtet/gewichtet
      (Ziehen = Kante, Shift + Ziehen = verschieben; Graph wird im localStorage gespeichert)
- [x] 2: Zufallsgenerator, Leeren (Schalter "Connected": zusammenhängend bzw. gerichtet von 0 aus erreichbar)
- [x] 3: Python-Infrastruktur + BFS + Tests
- [x] 4: Pyodide-Bridge (Worker, Laden, Fehler, Timeout 10 s, Startknoten-Auswahl, Event-Log)
- [x] 5: Player (Snapshots, Play/Pause, Schritte, Speed), BFS animiert
      (während der Wiedergabe ist der Graph gesperrt, nur Shift + Ziehen erlaubt; jede andere
      Änderung beendet die Wiedergabe. Tasten: Leertaste, ←/→, Home/End; Klick im Log springt)
- [x] 6: Feinschliff, README mit Screenshot (`docs/screenshot.png`), Link-Vorschau
      (`public/og-image.png`), Beispielgraph beim ersten Besuch, GitHub-Link, Hinweis bei
      `supports_directed=False`, reduzierte Bewegung
- [ ] 7+: Nicolas Algorithmen: DFS → Dijkstra → Prim → Kruskal → Borůvka → Floyd-Warshall
