"""The graph that every algorithm receives as input."""

from dataclasses import dataclass
from typing import Any

type Weight = int | float


@dataclass(frozen=True)
class Edge:
    """An edge from `u` to `v`. In an undirected graph the direction has no meaning.

    `frozen=True` makes edges immutable and hashable, so they can be put into
    sets or used as dict keys (like a Java record).
    """

    id: int
    u: int
    v: int
    weight: Weight

    def other(self, node: int) -> int:
        """The endpoint that is not `node`. Handy in undirected graphs."""
        if node == self.u:
            return self.v
        if node == self.v:
            return self.u
        raise ValueError(f"node {node} is not an endpoint of edge {self.id}")


class Graph:
    """Read-only graph.

    - `nodes`: node ids, sorted
    - `edges`: all edges, sorted by id
    - `neighbors(u)`: pairs `(v, edge)` for every edge leaving `u`, sorted by `v`
    - `directed`, `weighted`: graph properties. Unweighted means all weights are 1.

    In an undirected graph an edge {a, b} shows up in `neighbors(a)` and in
    `neighbors(b)`, both times as the same `Edge` object with the same id.
    """

    def __init__(
        self,
        nodes: list[int],
        edges: list[Edge],
        *,
        directed: bool = False,
        weighted: bool = False,
    ) -> None:
        self.nodes: list[int] = sorted(nodes)
        self.edges: list[Edge] = sorted(edges, key=lambda e: e.id)
        self.directed = directed
        self.weighted = weighted

        self._edges_by_id = {edge.id: edge for edge in self.edges}
        self._adjacency: dict[int, list[tuple[int, Edge]]] = {node: [] for node in self.nodes}
        for edge in self.edges:
            self._adjacency[edge.u].append((edge.v, edge))
            if not directed:
                self._adjacency[edge.v].append((edge.u, edge))
        for neighbors in self._adjacency.values():
            neighbors.sort(key=lambda pair: (pair[0], pair[1].id))

    def neighbors(self, u: int) -> list[tuple[int, Edge]]:
        """Pairs `(v, edge)` for every edge leaving `u`, sorted by `v`."""
        return self._adjacency[u]

    def has_node(self, node: int) -> bool:
        return node in self._adjacency

    def has_edge(self, edge_id: int) -> bool:
        return edge_id in self._edges_by_id

    def edge(self, edge_id: int) -> Edge:
        return self._edges_by_id[edge_id]

    def __repr__(self) -> str:
        kind = "directed" if self.directed else "undirected"
        return f"Graph({kind}, {len(self.nodes)} nodes, {len(self.edges)} edges)"

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Graph:
        """Builds a graph from the JSON the frontend sends:

        {"directed": bool, "weighted": bool,
         "nodes": [{"id": 0, "x": ..., "y": ...}, ...],
         "edges": [{"id": 0, "source": 0, "target": 1, "weight": 4}, ...]}
        """
        weighted = bool(data["weighted"])
        nodes = [int(node["id"]) for node in data["nodes"]]
        edges = [
            Edge(
                id=int(edge["id"]),
                u=int(edge["source"]),
                v=int(edge["target"]),
                weight=edge["weight"] if weighted else 1,
            )
            for edge in data["edges"]
        ]
        return cls(nodes, edges, directed=bool(data["directed"]), weighted=weighted)
