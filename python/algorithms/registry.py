"""All algorithms the visualizer offers. The frontend builds its menu from this list.

To add an algorithm:
1. write `python/algorithms/<name>.py` with a generator function
2. import it here and add an `Algorithm(...)` entry to ALGORITHMS
3. write `python/tests/test_<name>.py`
"""

import json
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from typing import Any

from .bfs import bfs


@dataclass(frozen=True)
class Algorithm:
    id: str
    """Short id used by the frontend, e.g. "bfs"."""
    name: str
    """Display name."""
    function: Callable[..., Iterator[Any]]
    """Generator function: f(graph) or f(graph, start)."""
    needs_start: bool
    """True if the function takes a start node."""
    supports_directed: bool = True
    """False for algorithms that only make sense on undirected graphs (e.g. MST)."""

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "needsStart": self.needs_start,
            "supportsDirected": self.supports_directed,
        }


ALGORITHMS: dict[str, Algorithm] = {
    algorithm.id: algorithm
    for algorithm in [
        Algorithm("bfs", "Breadth-first search (BFS)", bfs, needs_start=True),
    ]
}


def algorithm_list() -> str:
    """Metadata of all algorithms as JSON, for the frontend menu."""
    return json.dumps([algorithm.to_dict() for algorithm in ALGORITHMS.values()])
