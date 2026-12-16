import type { SerializedGraph } from "../model/graph";
import type { Point } from "../render/geometry";

export interface RandomGraphOptions {
  nodeCount: number;
  /** Fraction of all possible edges, 0..1. */
  density: number;
  directed: boolean;
  weighted: boolean;
  /**
   * Guarantee connectivity. Undirected: one component.
   * Directed: every node is reachable from node 0.
   */
  connected: boolean;
  /** Area the nodes are placed in. */
  width: number;
  height: number;
  /** Random source returning values in [0, 1). Defaults to Math.random. */
  random?: () => number;
}

const PADDING = 40;
/** Extra room at the bottom for the help line. */
const PADDING_BOTTOM = 64;
const MIN_WEIGHT = 1;
const MAX_WEIGHT = 20;

/** Maximum number of edges a simple graph with n nodes can have. */
export function maxEdgeCount(nodeCount: number, directed: boolean): number {
  const pairs = (nodeCount * (nodeCount - 1)) / 2;
  return directed ? 2 * pairs : pairs;
}

/**
 * Creates a random graph that is pleasant to look at: nodes are spread out
 * evenly, and edges prefer nearby nodes so there are few crossings.
 *
 * Every candidate edge gets a score: its length times a random factor.
 * Edges with lower scores are picked first, so short edges are likely but
 * not guaranteed.
 */
export function generateRandomGraph(options: RandomGraphOptions): SerializedGraph {
  const random = options.random ?? Math.random;
  const n = Math.max(0, Math.floor(options.nodeCount));
  const positions = placeNodes(n, options.width, options.height, random);

  // All candidate edges, sorted by score.
  const candidates: { source: number; target: number; score: number }[] = [];
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      if (a === b || (!options.directed && b < a)) continue;
      const length = Math.hypot(positions[a]!.x - positions[b]!.x, positions[a]!.y - positions[b]!.y);
      candidates.push({ source: a, target: b, score: length * (0.6 + random()) });
    }
  }
  candidates.sort((x, y) => x.score - y.score);

  const chosen: { source: number; target: number }[] = [];
  const used = new Set<string>();
  const add = (source: number, target: number): void => {
    used.add(`${source}-${target}`);
    if (!options.directed) used.add(`${target}-${source}`);
    chosen.push({ source, target });
  };

  if (options.connected && n > 1) {
    // Grow a tree from node 0: repeatedly attach the outside node with the
    // best-scored edge to the tree. Edges point away from node 0, so in a
    // directed graph every node is reachable from it.
    const inTree = new Set<number>([0]);
    while (inTree.size < n) {
      const next = candidates.find(
        (c) =>
          (inTree.has(c.source) && !inTree.has(c.target)) ||
          (!options.directed && inTree.has(c.target) && !inTree.has(c.source)),
      )!;
      const [from, to] = inTree.has(next.source) ? [next.source, next.target] : [next.target, next.source];
      add(from, to);
      inTree.add(to);
    }
  }

  const target = Math.round(clamp(options.density, 0, 1) * maxEdgeCount(n, options.directed));
  for (const c of candidates) {
    if (chosen.length >= target) break;
    if (!used.has(`${c.source}-${c.target}`)) add(c.source, c.target);
  }

  return {
    directed: options.directed,
    weighted: options.weighted,
    nodes: positions.map((p, id) => ({ id, x: Math.round(p.x), y: Math.round(p.y) })),
    edges: chosen.map((e, id) => ({
      id,
      source: e.source,
      target: e.target,
      weight: MIN_WEIGHT + Math.floor(random() * (MAX_WEIGHT - MIN_WEIGHT + 1)),
    })),
  };
}

/**
 * Places n points so they keep a minimum distance from each other
 * (rejection sampling). If a point doesn't fit, the distance shrinks.
 */
function placeNodes(n: number, width: number, height: number, random: () => number): Point[] {
  // On small canvases the paddings shrink, so at least 60% of each
  // dimension stays usable and the nodes never collapse onto a line.
  const side = Math.min(PADDING, width * 0.2);
  const top = Math.min(PADDING, height * 0.15);
  const bottom = Math.min(PADDING_BOTTOM, height * 0.25);
  const w = Math.max(1, width - 2 * side);
  const h = Math.max(1, height - top - bottom);
  let minDistance = 0.8 * Math.sqrt((w * h) / Math.max(1, n));
  const points: Point[] = [];

  while (points.length < n) {
    let placed = false;
    for (let attempt = 0; attempt < 60 && !placed; attempt++) {
      const p = { x: side + random() * w, y: top + random() * h };
      if (points.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= minDistance)) {
        points.push(p);
        placed = true;
      }
    }
    if (!placed) minDistance *= 0.9;
  }
  return points;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Small seeded random generator (Mulberry32), for reproducible tests. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
