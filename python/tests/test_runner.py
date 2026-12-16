import json

import pytest
from helpers import make_graph

from algorithms.events import visit
from algorithms.registry import algorithm_list
from algorithms.runner import AlgorithmError, collect_steps, run

GRAPH = make_graph([(0, 1), (1, 2)])
GRAPH_JSON = json.dumps(
    {
        "directed": False,
        "weighted": False,
        "nodes": [{"id": n, "x": 0, "y": 0} for n in range(3)],
        "edges": [
            {"id": 0, "source": 0, "target": 1, "weight": 1},
            {"id": 1, "source": 1, "target": 2, "weight": 1},
        ],
    }
)


# ---------- collect_steps ----------


def test_single_events_and_lists_become_steps():
    def algorithm(graph):
        yield visit(0)
        yield [visit(1), visit(2)]

    assert collect_steps(algorithm, GRAPH) == [
        [visit(0)],
        [visit(1), visit(2)],
    ]


def test_forgotten_yield_is_explained():
    def algorithm(graph):
        visit(0)

    with pytest.raises(AlgorithmError, match="at least one `yield`"):
        collect_steps(algorithm, GRAPH)


def test_returning_a_list_is_explained():
    def algorithm(graph):
        return [visit(0)]

    with pytest.raises(AlgorithmError, match="must be a generator"):
        collect_steps(algorithm, GRAPH)


def test_invalid_event_reports_step_index():
    def algorithm(graph):
        yield visit(0)
        yield visit(42)

    with pytest.raises(AlgorithmError, match=r"Step 1: .*not a node"):
        collect_steps(algorithm, GRAPH)


def test_infinite_generator_is_stopped():
    def algorithm(graph):
        while True:
            yield visit(0)

    with pytest.raises(AlgorithmError, match="infinite loop"):
        collect_steps(algorithm, GRAPH, max_events=100)


# ---------- run (what the frontend calls) ----------


def test_run_returns_json_steps():
    result = json.loads(run("bfs", GRAPH_JSON, start=0))
    assert result["ok"] is True
    assert result["steps"][0] == [
        {"type": "discover", "node": 0},
        {"type": "set_label", "node": 0, "value": 0, "note": "start at node 0"},
    ]


@pytest.mark.parametrize(
    ("algorithm_id", "start", "message"),
    [
        ("nope", 0, "Unknown algorithm"),
        ("bfs", None, "needs a start node"),
        ("bfs", 99, "needs a start node"),
    ],
)
def test_run_reports_errors(algorithm_id, start, message):
    result = json.loads(run(algorithm_id, GRAPH_JSON, start=start))
    assert result["ok"] is False
    assert message in result["error"]


def test_run_traceback_points_at_the_algorithm(monkeypatch):
    def broken(graph, start):
        yield visit(start)
        raise KeyError("oops")

    from algorithms import registry

    monkeypatch.setitem(
        registry.ALGORITHMS, "bfs", registry.Algorithm("bfs", "BFS", broken, needs_start=True)
    )
    result = json.loads(run("bfs", GRAPH_JSON, start=0))
    assert result["ok"] is False
    assert result["error"] == "KeyError: 'oops'"
    assert "in broken" in result["traceback"]
    # The traceback starts in the algorithm, not in the runner's own functions.
    assert "in collect_steps" not in result["traceback"]
    assert "in run" not in result["traceback"]


def test_algorithm_list_is_json_metadata():
    algorithms = json.loads(algorithm_list())
    assert {"id": "bfs", "name": "Breadth-first search (BFS)", "needsStart": True, "supportsDirected": True} in algorithms
