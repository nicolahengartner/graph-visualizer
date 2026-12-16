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
def bfs(graph: Graph, start: int) -> Iterator[dict]: ...   # mit Startknoten
def kruskal(graph: Graph) -> Iterator[dict]: ...           # ohne Startknoten
```

`Graph` (aus `algorithms/graph.py`):
- `graph.nodes`: Liste der Knoten-IDs (`int`)
- `graph.edges`: Liste von `Edge(id, u, v, weight)`
- `graph.neighbors(u)`: Liste von `(v, edge)`
- `graph.directed`, `graph.weighted`: `bool`. Ungewichtet heisst, alle Gewichte sind `1`.

Ungerichtete Kanten haben in beiden Richtungen **dieselbe Kanten-ID**.

### Ausgabe

Jedes Event ist ein `dict` mit `"type"`. In `algorithms/events.py` gibt es dafür Hilfsfunktionen
(z.B. `yield visit(u)`). Jedes Event darf zusätzlich ein Feld `note: str` haben
(Erklärung im Log), z.B. `visit(u, note="dequeue 3")`.

| type | Felder | Bedeutung / Darstellung |
|---|---|---|
| `discover` | `node` | Knoten entdeckt, liegt in Queue/Stack/Heap (Frontier) |
| `visit` | `node` | Knoten wird verarbeitet bzw. abgeschlossen |
| `consider` | `edge` | Kante wird geprüft. Nur **in diesem Schritt** hervorgehoben |
| `select_edge` | `edge` | Kante gehört zum Ergebnis (Suchbaum, MST, Kürzeste-Wege-Baum) |
| `deselect_edge` | `edge` | Kante fliegt wieder raus (z.B. Dijkstra findet besseren Vorgänger) |
| `reject_edge` | `edge` | Kante verworfen (z.B. Kruskal: würde Zyklus bilden) |
| `set_label` | `node`, `value` | Wert am Knoten (Distanz, Zeitstempel …). `None` = ∞ |

Reserviert (folgt mit dem jeweiligen Algorithmus):
- `set_group` (`node`, `group`): Komponenten einfärben (Borůvka, Kruskal)
- `matrix_init` / `matrix_update` (`i`, `j`, `value`): Matrix-Ansicht (Floyd-Warshall)

### Regeln

- Events beschreiben **Änderungen**. Das Frontend berechnet daraus einen Snapshot pro Schritt
  (deshalb ist "Schritt zurück" trivial).
- Unendlich immer als `None`, **nie** `float('inf')` (wird zu `Infinity`, das ist kein gültiges JSON).
- Der Runner liefert `{"ok": true, "events": [...]}` oder `{"ok": false, "error": "<Traceback>"}`.
- Schutz: Timeout und maximale Anzahl Events. Endlosschleifen frieren die Seite nicht ein.
- Neuer Algorithmus = eine Datei in `python/algorithms/` + Eintrag in `registry.py` + Test.

## Phasen

- [x] 0: Setup (Vite, Layout, GitHub Action, pytest, CLAUDE.md)
- [x] 1: Graph-Modell, SVG-Renderer, Editor (Maus), Schalter gerichtet/gewichtet
      (Ziehen = Kante, Shift + Ziehen = verschieben; Graph wird im localStorage gespeichert)
- [x] 2: Zufallsgenerator, Leeren (Schalter "Connected": zusammenhängend bzw. gerichtet von 0 aus erreichbar)
- [ ] 3: Python-Infrastruktur + BFS + Tests
- [ ] 4: Pyodide-Bridge (Worker, Laden, Fehler, Timeout)
- [ ] 5: Player (Snapshots, Play/Pause, Schritte, Speed), BFS animiert
- [ ] 6: Feinschliff, README mit Screenshot
- [ ] 7+: Nicolas Algorithmen: DFS → Dijkstra → Prim → Kruskal → Borůvka → Floyd-Warshall
