import { describe, expect, it } from "vitest";
import { Graph, type SerializedGraph } from "../model/graph";
import { generateRandomGraph, maxEdgeCount, seededRandom, type RandomGraphOptions } from "./random";

const base: RandomGraphOptions = {
  nodeCount: 12,
  density: 0.3,
  directed: false,
  weighted: true,
  connected: true,
  width: 800,
  height: 600,
};

function generate(overrides: Partial<RandomGraphOptions> = {}, seed = 1): SerializedGraph {
  return generateRandomGraph({ ...base, random: seededRandom(seed), ...overrides });
}

/** Nodes reachable from `start`, following edge directions if directed. */
function reachable(data: SerializedGraph, start: number): Set<number> {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length > 0) {
    const u = stack.pop()!;
    for (const e of data.edges) {
      const next = e.source === u ? e.target : !data.directed && e.target === u ? e.source : null;
      if (next !== null && !seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return seen;
}

describe("generateRandomGraph", () => {
  it("creates the requested number of edges", () => {
    for (const directed of [false, true]) {
      const data = generate({ directed, density: 0.5 });
      expect(data.nodes).toHaveLength(12);
      expect(data.edges).toHaveLength(Math.round(0.5 * maxEdgeCount(12, directed)));
    }
  });

  it("produces a valid simple graph (no loops, no duplicates)", () => {
    for (const directed of [false, true]) {
      const data = generate({ directed, density: 1 });
      const graph = Graph.fromJSON(data);
      expect(graph.edgeCount).toBe(data.edges.length);
      expect(graph.edgeCount).toBe(maxEdgeCount(12, directed));
    }
  });

  it("is connected when requested, even at density 0", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const undirected = generate({ density: 0 }, seed);
      expect(undirected.edges).toHaveLength(11);
      expect(reachable(undirected, 0).size).toBe(12);

      const directed = generate({ directed: true, density: 0.05 }, seed);
      expect(reachable(directed, 0).size).toBe(12);
    }
  });

  it("can produce isolated nodes when not connected", () => {
    const data = generate({ connected: false, density: 0 });
    expect(data.edges).toHaveLength(0);
  });

  it("keeps nodes inside the area and apart from each other", () => {
    const data = generate({ nodeCount: 30 });
    for (const a of data.nodes) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x).toBeLessThanOrEqual(800);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeLessThanOrEqual(600);
      for (const b of data.nodes) {
        if (a.id !== b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(40);
      }
    }
  });

  it("uses most of the height even on a flat canvas", () => {
    const data = generate({ nodeCount: 10, width: 700, height: 180 });
    const ys = data.nodes.map((n) => n.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(70);
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(180);
    }
  });

  it("draws weights between 1 and 20", () => {
    const data = generate({ density: 1 });
    for (const e of data.edges) {
      expect(Number.isInteger(e.weight)).toBe(true);
      expect(e.weight).toBeGreaterThanOrEqual(1);
      expect(e.weight).toBeLessThanOrEqual(20);
    }
  });

  it("is reproducible with the same seed", () => {
    expect(generate({}, 42)).toEqual(generate({}, 42));
  });
});
