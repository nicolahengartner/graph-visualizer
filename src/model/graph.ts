export type NodeId = number;
export type EdgeId = number;

export interface GraphNode {
  readonly id: NodeId;
  x: number;
  y: number;
}

export interface GraphEdge {
  readonly id: EdgeId;
  readonly source: NodeId;
  readonly target: NodeId;
  weight: number;
}

/** Plain-JSON form of a graph: used for localStorage and as input for Python. */
export interface SerializedGraph {
  directed: boolean;
  weighted: boolean;
  nodes: { id: NodeId; x: number; y: number }[];
  edges: { id: EdgeId; source: NodeId; target: NodeId; weight: number }[];
}

/**
 * What kind of change happened:
 * - "layout": only node positions changed (the graph is the same for algorithms)
 * - "structure": nodes, edges, weights or graph properties changed
 */
export type GraphChange = "layout" | "structure";

type Listener = (change: GraphChange) => void;

/**
 * Editable graph model. Every mutation notifies subscribers, which re-render
 * and persist the graph.
 *
 * Invariants:
 * - no self-loops
 * - no parallel edges (undirected: at most one edge per node pair;
 *   directed: at most one edge per direction)
 */
export class Graph {
  private readonly nodeMap = new Map<NodeId, GraphNode>();
  private readonly edgeMap = new Map<EdgeId, GraphEdge>();
  private readonly listeners = new Set<Listener>();
  private nextEdgeId = 0;
  private _directed = false;
  private _weighted = false;

  get directed(): boolean {
    return this._directed;
  }

  get weighted(): boolean {
    return this._weighted;
  }

  /** Nodes sorted by id. */
  get nodes(): GraphNode[] {
    return [...this.nodeMap.values()].sort((a, b) => a.id - b.id);
  }

  /** Edges sorted by id. */
  get edges(): GraphEdge[] {
    return [...this.edgeMap.values()].sort((a, b) => a.id - b.id);
  }

  get nodeCount(): number {
    return this.nodeMap.size;
  }

  get edgeCount(): number {
    return this.edgeMap.size;
  }

  getNode(id: NodeId): GraphNode | undefined {
    return this.nodeMap.get(id);
  }

  getEdge(id: EdgeId): GraphEdge | undefined {
    return this.edgeMap.get(id);
  }

  /** Registers a change listener and returns a function that removes it. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // ---------- Nodes ----------

  /** Adds a node with the smallest unused id, so labels stay compact. */
  addNode(x: number, y: number): GraphNode {
    let id = 0;
    while (this.nodeMap.has(id)) id++;
    const node: GraphNode = { id, x, y };
    this.nodeMap.set(id, node);
    this.emit();
    return node;
  }

  moveNode(id: NodeId, x: number, y: number): void {
    const node = this.nodeMap.get(id);
    if (!node || (node.x === x && node.y === y)) return;
    node.x = x;
    node.y = y;
    this.emit("layout");
  }

  /** Removes the node and all edges touching it. */
  removeNode(id: NodeId): void {
    if (!this.nodeMap.delete(id)) return;
    for (const edge of this.edgeMap.values()) {
      if (edge.source === id || edge.target === id) this.edgeMap.delete(edge.id);
    }
    this.emit();
  }

  // ---------- Edges ----------

  /**
   * Finds the edge from `source` to `target`. In an undirected graph the
   * direction is ignored.
   */
  findEdge(source: NodeId, target: NodeId): GraphEdge | undefined {
    for (const edge of this.edgeMap.values()) {
      if (edge.source === source && edge.target === target) return edge;
      if (!this._directed && edge.source === target && edge.target === source) return edge;
    }
    return undefined;
  }

  canAddEdge(source: NodeId, target: NodeId): boolean {
    return (
      source !== target &&
      this.nodeMap.has(source) &&
      this.nodeMap.has(target) &&
      this.findEdge(source, target) === undefined
    );
  }

  /** Adds an edge, or returns null if it would break an invariant. */
  addEdge(source: NodeId, target: NodeId, weight = 1): GraphEdge | null {
    if (!this.canAddEdge(source, target)) return null;
    const edge: GraphEdge = { id: this.nextEdgeId++, source, target, weight };
    this.edgeMap.set(edge.id, edge);
    this.emit();
    return edge;
  }

  removeEdge(id: EdgeId): void {
    if (this.edgeMap.delete(id)) this.emit();
  }

  setWeight(id: EdgeId, weight: number): void {
    const edge = this.edgeMap.get(id);
    if (!edge || edge.weight === weight || !Number.isFinite(weight)) return;
    edge.weight = weight;
    this.emit();
  }

  // ---------- Graph properties ----------

  /**
   * Switches between directed and undirected. When switching to undirected,
   * a pair of opposite edges (a→b and b→a) collapses into the older one.
   */
  setDirected(directed: boolean): void {
    if (this._directed === directed) return;
    this._directed = directed;
    if (!directed) {
      const seen = new Set<string>();
      for (const edge of this.edges) {
        const key = pairKey(edge.source, edge.target);
        if (seen.has(key)) this.edgeMap.delete(edge.id);
        else seen.add(key);
      }
    }
    this.emit();
  }

  setWeighted(weighted: boolean): void {
    if (this._weighted === weighted) return;
    this._weighted = weighted;
    this.emit();
  }

  clear(): void {
    this.nodeMap.clear();
    this.edgeMap.clear();
    this.nextEdgeId = 0;
    this.emit();
  }

  // ---------- Serialization ----------

  toJSON(): SerializedGraph {
    return {
      directed: this._directed,
      weighted: this._weighted,
      nodes: this.nodes.map(({ id, x, y }) => ({ id, x, y })),
      edges: this.edges.map(({ id, source, target, weight }) => ({ id, source, target, weight })),
    };
  }

  /**
   * Replaces the whole graph with `data`. Edges that violate the invariants
   * are dropped. Throws if `data` does not have the expected shape.
   */
  load(data: unknown): void {
    if (!isSerializedGraph(data)) throw new Error("Invalid graph data");
    this.nodeMap.clear();
    this.edgeMap.clear();
    this._directed = data.directed;
    this._weighted = data.weighted;
    for (const { id, x, y } of data.nodes) this.nodeMap.set(id, { id, x, y });
    for (const { id, source, target, weight } of data.edges) {
      if (this.canAddEdge(source, target) && !this.edgeMap.has(id)) {
        this.edgeMap.set(id, { id, source, target, weight });
      }
    }
    this.nextEdgeId = Math.max(-1, ...this.edgeMap.keys()) + 1;
    this.emit();
  }

  static fromJSON(data: unknown): Graph {
    const graph = new Graph();
    graph.load(data);
    return graph;
  }

  private emit(change: GraphChange = "structure"): void {
    for (const listener of this.listeners) listener(change);
  }
}

function pairKey(a: NodeId, b: NodeId): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}

function isSerializedGraph(data: unknown): data is SerializedGraph {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.directed === "boolean" &&
    typeof d.weighted === "boolean" &&
    Array.isArray(d.nodes) &&
    Array.isArray(d.edges) &&
    d.nodes.every(
      (n: Record<string, unknown>) =>
        isNonNegativeInt(n?.id) && isFiniteNumber(n?.x) && isFiniteNumber(n?.y),
    ) &&
    d.edges.every(
      (e: Record<string, unknown>) =>
        isNonNegativeInt(e?.id) &&
        isNonNegativeInt(e?.source) &&
        isNonNegativeInt(e?.target) &&
        isFiniteNumber(e?.weight),
    )
  );
}
