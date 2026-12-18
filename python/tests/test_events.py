import pytest
from helpers import make_graph

from algorithms.events import (
    EventError,
    consider,
    discover,
    select_edge,
    set_label,
    validate_event,
    visit,
)

GRAPH = make_graph([(0, 1), (1, 2)])


def test_constructors_build_plain_dicts():
    edge = GRAPH.edge(1)
    assert visit(0) == {"type": "visit", "node": 0}
    assert consider(edge, note="hi") == {"type": "consider", "edge": 1, "note": "hi"}
    assert select_edge(1) == {"type": "select_edge", "edge": 1}
    assert set_label(2, None) == {"type": "set_label", "node": 2, "value": None}


@pytest.mark.parametrize(
    "event",
    [
        discover(0),
        visit(2, note="done"),
        consider(0),
        set_label(1, 3.5),
        set_label(1, "a"),
        set_label(1, None),
    ],
)
def test_valid_events_pass(event):
    validate_event(event, GRAPH)


@pytest.mark.parametrize(
    ("event", "message"),
    [
        ("visit 0", "expected an event dict"),
        ({"type": "explode"}, "unknown event type"),
        ({"type": ["visit"], "node": 0}, "unknown event type"),
        ({"type": "visit"}, "missing field"),
        ({"type": "visit", "node": 0, "edge": 1}, "unexpected field"),
        (visit(9), "not a node"),
        (visit(True), "not a node"),
        (consider(5), "not an edge id"),
        (set_label(0, float("inf")), "use None for infinity"),
        (set_label(0, [1]), "must be a number"),
        ({"type": "visit", "node": 0, "note": 3}, "note must be a string"),
    ],
)
def test_invalid_events_are_rejected(event, message):
    with pytest.raises(EventError, match=message):
        validate_event(event, GRAPH)
