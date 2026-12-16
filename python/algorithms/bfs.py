"""Breadth-first search: the reference implementation.

BFS explores the graph in layers: first the start node, then all its
neighbors, then their neighbors, and so on. A FIFO queue keeps that order.
The label of each node is its distance in edges (hops) from the start.

Events per step:
- dequeue a node                  → visit
- look at an edge                 → consider
- reach an undiscovered neighbor  → select_edge + discover + set_label (one step)
"""

from collections import deque
from collections.abc import Iterator

from .events import Event, consider, discover, select_edge, set_label, visit
from .graph import Graph


def bfs(graph: Graph, start: int) -> Iterator[Event | list[Event]]:
    # Distance from start in hops. A node is "discovered" once it has an entry.
    distance = {start: 0}
    queue = deque([start])  # deque: O(1) append and popleft (a list's pop(0) is O(n))

    yield [discover(start), set_label(start, 0, note=f"start at node {start}")]

    while queue:
        u = queue.popleft()
        yield visit(u, note=f"dequeue {u}")

        for v, edge in graph.neighbors(u):
            yield consider(edge, note=f"check edge {u}–{v}")
            if v in distance:
                continue

            distance[v] = distance[u] + 1
            queue.append(v)
            yield [
                select_edge(edge),
                discover(v),
                set_label(v, distance[v], note=f"discover {v} at distance {distance[v]}"),
            ]
