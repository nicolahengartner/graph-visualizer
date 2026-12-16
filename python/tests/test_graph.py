import pytest
from helpers import make_graph

from algorithms.graph import Edge, Graph


def test_undirected_edge_appears_on_both_sides_with_same_id():
    graph = make_graph([(0, 1)])
    [(v, edge_from_0)] = graph.neighbors(0)
    [(u, edge_from_1)] = graph.neighbors(1)
    assert (v, u) == (1, 0)
    assert edge_from_0 is edge_from_1


def test_directed_edge_only_leaves_its_source():
    graph = make_graph([(0, 1)], directed=True)
    assert [v for v, _ in graph.neighbors(0)] == [1]
    assert graph.neighbors(1) == []


def test_neighbors_are_sorted():
    graph = make_graph([(0, 3), (0, 1), (2, 0)])
    assert [v for v, _ in graph.neighbors(0)] == [1, 2, 3]


def test_unweighted_graph_uses_weight_one():
    data = {
        "directed": False,
        "weighted": False,
        "nodes": [{"id": 0, "x": 0, "y": 0}, {"id": 1, "x": 0, "y": 0}],
        "edges": [{"id": 7, "source": 0, "target": 1, "weight": 42}],
    }
    graph = Graph.from_dict(data)
    assert graph.edge(7).weight == 1


def test_isolated_nodes_are_kept():
    graph = make_graph([(0, 1)], nodes=[5])
    assert graph.nodes == [0, 1, 5]
    assert graph.neighbors(5) == []


def test_edge_other():
    edge = Edge(id=0, u=2, v=5, weight=1)
    assert edge.other(2) == 5
    assert edge.other(5) == 2
    with pytest.raises(ValueError):
        edge.other(3)
