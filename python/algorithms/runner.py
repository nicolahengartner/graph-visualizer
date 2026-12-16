"""Runs an algorithm to completion and returns its steps as JSON.

This is the only module the frontend calls (through Pyodide):

    run("bfs", graph_json, start=0)
    → '{"ok": true, "steps": [[event, ...], ...]}'
    → '{"ok": false, "error": "...", "traceback": "..."}'
"""

import json
import traceback
from collections.abc import Callable, Iterator
from typing import Any

from .events import Event, EventError, validate_event
from .graph import Graph
from .registry import ALGORITHMS

# Protection against generators that never end.
MAX_EVENTS = 20_000

type Step = list[Event]


class AlgorithmError(Exception):
    """A problem with a clear message, shown without a traceback."""


def collect_steps(
    algorithm: Callable[..., Any],
    graph: Graph,
    *args: Any,
    max_events: int = MAX_EVENTS,
) -> list[Step]:
    """Runs the generator and returns its steps.

    A yielded event becomes a step of its own, a yielded list of events
    becomes one step. Every event is validated against the graph.
    """
    name = getattr(algorithm, "__name__", "algorithm")
    generator = algorithm(graph, *args)
    if generator is None:
        raise AlgorithmError(f"{name}() returned None. A generator needs at least one `yield`.")
    if not isinstance(generator, Iterator):
        raise AlgorithmError(
            f"{name}() must be a generator function (use `yield`), "
            f"but it returned a {type(generator).__name__}."
        )

    steps: list[Step] = []
    event_count = 0
    for index, item in enumerate(generator):
        events = item if isinstance(item, list) else [item]
        if not events:
            raise AlgorithmError(f"Step {index}: yielded an empty list.")
        for event in events:
            try:
                validate_event(event, graph)
            except EventError as error:
                raise AlgorithmError(f"Step {index}: {error}") from None

        event_count += len(events)
        if event_count > max_events:
            raise AlgorithmError(f"More than {max_events} events. Is there an infinite loop?")
        steps.append(events)
    return steps


def run(algorithm_id: str, graph_data: str | dict[str, Any], start: int | None = None) -> str:
    """Entry point for the frontend. Never raises: errors are part of the result."""
    try:
        algorithm = ALGORITHMS.get(algorithm_id)
        if algorithm is None:
            raise AlgorithmError(f"Unknown algorithm {algorithm_id!r}.")

        data = json.loads(graph_data) if isinstance(graph_data, str) else graph_data
        graph = Graph.from_dict(data)

        if graph.directed and not algorithm.supports_directed:
            raise AlgorithmError(f"{algorithm.name} needs an undirected graph.")

        args: list[Any] = []
        if algorithm.needs_start:
            if start is None or not graph.has_node(start):
                raise AlgorithmError(f"{algorithm.name} needs a start node.")
            args.append(start)

        steps = collect_steps(algorithm.function, graph, *args)
        # allow_nan=False: Infinity/NaN are not valid JSON and would break the frontend.
        return json.dumps({"ok": True, "steps": steps}, allow_nan=False)

    except AlgorithmError as error:
        return json.dumps({"ok": False, "error": str(error)})
    except Exception as error:
        return json.dumps(
            {
                "ok": False,
                "error": f"{type(error).__name__}: {error}",
                "traceback": _traceback_without_runner(error),
            }
        )


def _traceback_without_runner(error: BaseException) -> str:
    """The traceback starting at the first frame outside this module,
    so it points at the line in the algorithm that failed."""
    tb = error.__traceback__
    while tb is not None and tb.tb_frame.f_code.co_filename == __file__:
        tb = tb.tb_next
    return "".join(traceback.format_exception(type(error), error, tb))
