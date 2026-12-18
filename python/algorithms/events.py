"""Events: what an algorithm reports to the visualizer.

Use the constructor functions instead of writing dicts by hand:

    yield visit(u)
    yield consider(edge, note="check neighbor")

To show several changes as ONE animation step, yield a list:

    yield [select_edge(edge), discover(v), set_label(v, dist)]

Every function takes an optional `note`: a short explanation shown in the log.
Edges can be passed as `Edge` object or as edge id.
"""

import math
from typing import Any

from .graph import Edge, Graph

type Event = dict[str, Any]
type EdgeRef = Edge | int
type LabelValue = int | float | str | None


# ---------- Node events ----------


def discover(node: int, note: str | None = None) -> Event:
    """Node was found and waits in the frontier (queue, stack, heap)."""
    return _event("discover", note, node=node)


def visit(node: int, note: str | None = None) -> Event:
    """Node is being processed or is finished."""
    return _event("visit", note, node=node)


def set_label(node: int, value: LabelValue, note: str | None = None) -> Event:
    """Shows a value next to the node, e.g. its distance. `None` is shown as ∞."""
    return _event("set_label", note, node=node, value=value)


# ---------- Edge events ----------


def consider(edge: EdgeRef, note: str | None = None) -> Event:
    """Edge is being looked at. Highlighted only during this step."""
    return _event("consider", note, edge=_edge_id(edge))


def select_edge(edge: EdgeRef, note: str | None = None) -> Event:
    """Edge becomes part of the result (search tree, MST, shortest path tree)."""
    return _event("select_edge", note, edge=_edge_id(edge))


def deselect_edge(edge: EdgeRef, note: str | None = None) -> Event:
    """Edge is removed from the result again (e.g. a better predecessor was found)."""
    return _event("deselect_edge", note, edge=_edge_id(edge))


def reject_edge(edge: EdgeRef, note: str | None = None) -> Event:
    """Edge is discarded for good (e.g. it would close a cycle)."""
    return _event("reject_edge", note, edge=_edge_id(edge))


def _event(event_type: str, note: str | None, **fields: Any) -> Event:
    event: Event = {"type": event_type, **fields}
    if note is not None:
        event["note"] = note
    return event


def _edge_id(edge: EdgeRef) -> int:
    return edge.id if isinstance(edge, Edge) else edge


# ---------- Validation ----------

# Required fields per event type (besides "type" and the optional "note").
EVENT_FIELDS: dict[str, set[str]] = {
    "discover": {"node"},
    "visit": {"node"},
    "set_label": {"node", "value"},
    "consider": {"edge"},
    "select_edge": {"edge"},
    "deselect_edge": {"edge"},
    "reject_edge": {"edge"},
}


class EventError(ValueError):
    """An event does not follow the format the frontend expects."""


def validate_event(event: object, graph: Graph) -> None:
    """Raises EventError with a readable message if `event` is malformed."""
    if not isinstance(event, dict):
        raise EventError(f"expected an event dict, got {type(event).__name__}: {event!r}")

    event_type = event.get("type")
    if not isinstance(event_type, str) or event_type not in EVENT_FIELDS:
        known = ", ".join(sorted(EVENT_FIELDS))
        raise EventError(f"unknown event type {event_type!r} (known: {known})")

    required = EVENT_FIELDS[event_type]
    fields = set(event) - {"type", "note"}
    if missing := required - fields:
        raise EventError(f"{event_type}: missing field(s) {sorted(missing)}")
    if extra := fields - required:
        raise EventError(f"{event_type}: unexpected field(s) {sorted(extra)}")

    if "node" in event and not (_is_int(event["node"]) and graph.has_node(event["node"])):
        raise EventError(f"{event_type}: {event['node']!r} is not a node of the graph")
    if "edge" in event and not (_is_int(event["edge"]) and graph.has_edge(event["edge"])):
        raise EventError(f"{event_type}: {event['edge']!r} is not an edge id of the graph")
    if "value" in event:
        _check_label_value(event["value"])
    if "note" in event and not isinstance(event["note"], str):
        raise EventError(f"{event_type}: note must be a string, got {event['note']!r}")


def _check_label_value(value: object) -> None:
    if value is None or isinstance(value, str):
        return
    if isinstance(value, float) and math.isinf(value):
        raise EventError("set_label: use None for infinity, not float('inf')")
    if not _is_number(value) or (isinstance(value, float) and math.isnan(value)):
        raise EventError(f"set_label: value must be a number, a string or None, got {value!r}")


def _is_int(value: object) -> bool:
    # bool is a subclass of int in Python, but True is not a valid node id.
    return isinstance(value, int) and not isinstance(value, bool)


def _is_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)
