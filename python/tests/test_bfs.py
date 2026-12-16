from helpers import (
    discovered_nodes,
    final_labels,
    flatten,
    make_graph,
    of_type,
    run_steps,
    selected_edges,
    visited_nodes,
)

from algorithms.bfs import bfs

#   0 ─ 1 ─ 3
#   │   │
#   2 ─ 4       5 (isolated)
EDGES = [(0, 1), (0, 2), (1, 3), (1, 4), (2, 4)]


def run_bfs(graph, start):
    return flatten(run_steps(bfs, graph, start))


def test_visits_in_layers():
    events = run_bfs(make_graph(EDGES, nodes=[5]), 0)
    assert visited_nodes(events) == [0, 1, 2, 3, 4]


def test_labels_are_hop_distances():
    events = run_bfs(make_graph(EDGES, nodes=[5]), 0)
    assert final_labels(events) == {0: 0, 1: 1, 2: 1, 3: 2, 4: 2}


def test_unreachable_node_is_never_touched():
    events = run_bfs(make_graph(EDGES, nodes=[5]), 0)
    assert 5 not in discovered_nodes(events)
    assert 5 not in visited_nodes(events)


def test_every_node_is_discovered_and_visited_once():
    events = run_bfs(make_graph(EDGES), 3)
    assert sorted(discovered_nodes(events)) == [0, 1, 2, 3, 4]
    assert sorted(visited_nodes(events)) == [0, 1, 2, 3, 4]


def test_selected_edges_form_a_bfs_tree():
    events = run_bfs(make_graph(EDGES), 0)
    # 5 nodes → 4 tree edges. Edge 4 (2–4) is not needed: 4 is reached via 1 first.
    assert selected_edges(events) == {0, 1, 2, 3}
    assert of_type(events, "deselect_edge") == []


def test_follows_edge_direction():
    # 0 → 1 ← 2: node 2 cannot be reached from 0
    graph = make_graph([(0, 1), (2, 1)], directed=True)
    assert visited_nodes(run_bfs(graph, 0)) == [0, 1]
    assert visited_nodes(run_bfs(graph, 2)) == [2, 1]


def test_discovery_is_one_step():
    steps = run_steps(bfs, make_graph([(0, 1)]), 0)
    discovery = [step for step in steps if {"type": "discover", "node": 1} in step]
    assert len(discovery) == 1
    assert [event["type"] for event in discovery[0]] == ["select_edge", "discover", "set_label"]
