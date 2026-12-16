"""Helpers for algorithm tests.

Typical use:

    graph = make_graph([(0, 1), (1, 2)])
    events = flatten(run_steps(bfs, graph, 0))
    assert visited_nodes(events) == [0, 1, 2]
"""

from collections.abc import Callable
from typing import Any

from algorithms.events import Event
from algorithms.graph import Graph
from algorithms.runner import Step, collect_steps


def make_graph(
    edges: list[tuple[int, int] | tuple[int, int, float]],
    *,
    directed: bool = False,
    nodes: list[int] | None = None,
) -> Graph:
    """Builds a graph from a short edge list.

    - edges: `(u, v)` or `(u, v, weight)`. The edge id is the position in the list.
    - nodes: extra nodes, e.g. isolated ones. Nodes used by edges are added automatically.
    - The graph is weighted if any edge has a weight.
    """
    weighted = any(len(edge) == 3 for edge in edges)
    node_ids = set(nodes or [])
    edge_dicts = []
    for edge_id, edge in enumerate(edges):
        u, v = edge[0], edge[1]
        weight = edge[2] if len(edge) == 3 else 1
        node_ids.update((u, v))
        edge_dicts.append({"id": edge_id, "source": u, "target": v, "weight": weight})

    # Same JSON shape the frontend sends, so tests cover Graph.from_dict too.
    return Graph.from_dict(
        {
            "directed": directed,
            "weighted": weighted,
            "nodes": [{"id": node, "x": 0, "y": 0} for node in sorted(node_ids)],
            "edges": edge_dicts,
        }
    )


def run_steps(algorithm: Callable[..., Any], graph: Graph, *args: Any) -> list[Step]:
    """Runs the algorithm like the frontend does. Fails on malformed events."""
    return collect_steps(algorithm, graph, *args)


def flatten(steps: list[Step]) -> list[Event]:
    """All events in order, without the grouping into steps."""
    return [event for step in steps for event in step]


def of_type(events: list[Event], event_type: str) -> list[Event]:
    return [event for event in events if event["type"] == event_type]


def visited_nodes(events: list[Event]) -> list[int]:
    """Nodes in the order of their `visit` events."""
    return [event["node"] for event in of_type(events, "visit")]


def discovered_nodes(events: list[Event]) -> list[int]:
    """Nodes in the order of their `discover` events."""
    return [event["node"] for event in of_type(events, "discover")]


def final_labels(events: list[Event]) -> dict[int, Any]:
    """The last label of each node."""
    return {event["node"]: event["value"] for event in of_type(events, "set_label")}


def selected_edges(events: list[Event]) -> set[int]:
    """Edge ids selected at the end (select_edge minus later deselect_edge)."""
    selected: set[int] = set()
    for event in events:
        if event["type"] == "select_edge":
            selected.add(event["edge"])
        elif event["type"] == "deselect_edge":
            selected.discard(event["edge"])
    return selected
