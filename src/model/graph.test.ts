import { describe, expect, it, vi } from "vitest";
import { Graph } from "./graph";

function triangle(): Graph {
  const g = new Graph();
  g.addNode(0, 0);
  g.addNode(10, 0);
  g.addNode(0, 10);
  g.addEdge(0, 1);
  g.addEdge(1, 2);
  g.addEdge(2, 0);
  return g;
}

describe("nodes", () => {
  it("reuses the smallest free id", () => {
    const g = new Graph();
    g.addNode(0, 0);
    g.addNode(0, 0);
    g.addNode(0, 0);
    g.removeNode(1);
    expect(g.addNode(0, 0).id).toBe(1);
    expect(g.addNode(0, 0).id).toBe(3);
  });

  it("removes incident edges with the node", () => {
    const g = triangle();
    g.removeNode(0);
    expect(g.edges.map((e) => [e.source, e.target])).toEqual([[1, 2]]);
  });
});

describe("edges", () => {
  it("rejects self-loops and unknown nodes", () => {
    const g = triangle();
    expect(g.addEdge(1, 1)).toBeNull();
    expect(g.addEdge(1, 99)).toBeNull();
  });

  it("rejects duplicates in both directions when undirected", () => {
    const g = triangle();
    expect(g.addEdge(0, 1)).toBeNull();
    expect(g.addEdge(1, 0)).toBeNull();
  });

  it("allows the opposite direction when directed", () => {
    const g = triangle();
    g.setDirected(true);
    expect(g.addEdge(0, 1)).toBeNull();
    expect(g.addEdge(1, 0)).not.toBeNull();
  });

  it("collapses opposite edges into the older one when switching to undirected", () => {
    const g = triangle();
    g.setDirected(true);
    const reverse = g.addEdge(1, 0)!;
    g.setDirected(false);
    expect(g.edgeCount).toBe(3);
    expect(g.getEdge(reverse.id)).toBeUndefined();
  });

  it("ignores non-finite weights", () => {
    const g = triangle();
    g.setWeight(0, Number.NaN);
    expect(g.getEdge(0)!.weight).toBe(1);
    g.setWeight(0, -2.5);
    expect(g.getEdge(0)!.weight).toBe(-2.5);
  });
});

describe("change notification", () => {
  it("notifies on mutation but not on no-ops", () => {
    const g = triangle();
    const listener = vi.fn();
    g.subscribe(listener);
    g.moveNode(0, 0, 0); // same position
    g.addEdge(0, 1); // duplicate
    expect(listener).not.toHaveBeenCalled();
    g.moveNode(0, 5, 5);
    expect(listener).toHaveBeenLastCalledWith("layout");
    g.setWeight(0, 3);
    expect(listener).toHaveBeenLastCalledWith("structure");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("serialization", () => {
  it("round-trips through JSON", () => {
    const g = triangle();
    g.setDirected(true);
    g.setWeighted(true);
    g.setWeight(1, 7);
    const copy = Graph.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    expect(copy.toJSON()).toEqual(g.toJSON());
  });

  it("continues edge ids after loading", () => {
    const g = Graph.fromJSON(triangle().toJSON());
    g.removeEdge(2);
    g.addNode(5, 5);
    expect(g.addEdge(3, 0)!.id).toBe(3);
  });

  it("rejects malformed data", () => {
    expect(() => Graph.fromJSON({ directed: true })).toThrow();
    expect(() =>
      Graph.fromJSON({ directed: false, weighted: false, nodes: [{ id: -1, x: 0, y: 0 }], edges: [] }),
    ).toThrow();
  });
});
