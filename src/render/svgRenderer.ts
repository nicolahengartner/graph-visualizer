import { formatLabel } from "../model/events";
import type { EdgeId, Graph, GraphEdge, NodeId } from "../model/graph";
import type { Snapshot } from "../player/snapshot";
import { edgeGeometry, formatWeight, type Point } from "./geometry";

export const NODE_RADIUS = 18;
const ARROW_LENGTH = 10;

export type Selection = { kind: "node"; id: NodeId } | { kind: "edge"; id: EdgeId };

/** Editor state the renderer needs to draw, besides the graph itself. */
export interface ViewState {
  selection: Selection | null;
  /** Edge being dragged out of a node. */
  edgePreview: { from: NodeId; to: Point } | null;
  /** Node the edge preview would connect to on release. */
  dropTarget: NodeId | null;
}

interface NodeElements {
  group: SVGGElement;
  label: SVGTextElement;
  /** Algorithm label below the node, e.g. its distance. */
  badge: SVGTextElement;
}

interface EdgeElements {
  group: SVGGElement;
  hit: SVGPathElement;
  line: SVGPathElement;
  weight: SVGTextElement;
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  return el;
}

/**
 * Draws a graph into an <svg>. Elements are keyed by node/edge id and updated
 * in place rather than recreated, so CSS transitions and event targets
 * survive re-renders.
 */
export class SvgRenderer {
  private readonly edgeLayer: SVGGElement;
  private readonly previewLayer: SVGGElement;
  private readonly nodeLayer: SVGGElement;
  private readonly previewLine: SVGPathElement;
  private readonly nodeEls = new Map<NodeId, NodeElements>();
  private readonly edgeEls = new Map<EdgeId, EdgeElements>();
  private readonly labelPositions = new Map<EdgeId, Point>();

  constructor(private readonly svg: SVGSVGElement) {
    this.addArrowMarker();
    this.edgeLayer = svg.appendChild(svgEl("g", { class: "edges" }));
    this.previewLayer = svg.appendChild(svgEl("g", { class: "preview" }));
    this.nodeLayer = svg.appendChild(svgEl("g", { class: "nodes" }));
    this.previewLine = this.previewLayer.appendChild(svgEl("path", { class: "edge-preview" }));
  }

  /** Center of an edge's weight label, in canvas coordinates (after the last render). */
  edgeLabelPosition(id: EdgeId): Point | undefined {
    return this.labelPositions.get(id);
  }

  /**
   * Draws the graph. `algorithm` is the state of an algorithm run being
   * played back, or null in editing mode.
   */
  render(graph: Graph, view: ViewState, algorithm: Snapshot | null = null): void {
    this.svg.classList.toggle("is-directed", graph.directed);
    this.svg.classList.toggle("is-weighted", graph.weighted);
    this.renderEdges(graph, view, algorithm);
    this.renderNodes(graph, view, algorithm);
    this.renderPreview(graph, view);
  }

  private renderNodes(graph: Graph, view: ViewState, algorithm: Snapshot | null): void {
    const alive = new Set<NodeId>();
    for (const node of graph.nodes) {
      alive.add(node.id);
      let els = this.nodeEls.get(node.id);
      if (!els) {
        els = this.createNode(node.id);
        this.nodeEls.set(node.id, els);
      }
      els.group.setAttribute("transform", `translate(${node.x},${node.y})`);
      els.group.classList.toggle(
        "is-selected",
        view.selection?.kind === "node" && view.selection.id === node.id,
      );
      els.group.classList.toggle("is-drop-target", view.dropTarget === node.id);

      setState(els.group, algorithm?.nodes.get(node.id));
      els.group.classList.toggle("is-active", algorithm?.active.has(node.id) ?? false);
      const hasLabel = algorithm?.labels.has(node.id) ?? false;
      els.badge.textContent = hasLabel ? formatLabel(algorithm!.labels.get(node.id)!) : "";
      els.badge.setAttribute("visibility", hasLabel ? "visible" : "hidden");
    }
    removeStale(this.nodeEls, alive);
  }

  private createNode(id: NodeId): NodeElements {
    const group = svgEl("g", { class: "node", "data-node-id": id });
    group.appendChild(svgEl("circle", { class: "node-body", r: NODE_RADIUS }));
    const label = group.appendChild(svgEl("text", { class: "node-label" }));
    label.textContent = String(id);
    const badge = group.appendChild(svgEl("text", { class: "node-badge", y: NODE_RADIUS + 13 }));
    this.nodeLayer.appendChild(group);
    return { group, label, badge };
  }

  private renderEdges(graph: Graph, view: ViewState, algorithm: Snapshot | null): void {
    const alive = new Set<EdgeId>();
    for (const edge of graph.edges) {
      const source = graph.getNode(edge.source);
      const target = graph.getNode(edge.target);
      if (!source || !target) continue;
      alive.add(edge.id);

      let els = this.edgeEls.get(edge.id);
      if (!els) {
        els = this.createEdge(edge);
        this.edgeEls.set(edge.id, els);
      }

      const curved = graph.directed && graph.findEdge(edge.target, edge.source) !== undefined;
      const geometry = edgeGeometry(source, target, {
        trimStart: NODE_RADIUS,
        trimEnd: NODE_RADIUS + (graph.directed ? ARROW_LENGTH : 0),
        curved,
      });
      els.hit.setAttribute("d", geometry.path);
      els.line.setAttribute("d", geometry.path);
      if (graph.directed) els.line.setAttribute("marker-end", "url(#arrowhead)");
      else els.line.removeAttribute("marker-end");

      els.weight.setAttribute("x", String(geometry.label.x));
      els.weight.setAttribute("y", String(geometry.label.y));
      els.weight.textContent = formatWeight(edge.weight);
      this.labelPositions.set(edge.id, geometry.label);

      els.group.classList.toggle(
        "is-selected",
        view.selection?.kind === "edge" && view.selection.id === edge.id,
      );
      setState(els.group, algorithm?.edges.get(edge.id));
      els.group.classList.toggle("is-considered", algorithm?.considered.has(edge.id) ?? false);
    }
    removeStale(this.edgeEls, alive);
    for (const id of this.labelPositions.keys()) {
      if (!alive.has(id)) this.labelPositions.delete(id);
    }
  }

  private createEdge(edge: GraphEdge): EdgeElements {
    const group = svgEl("g", { class: "edge", "data-edge-id": edge.id });
    const hit = group.appendChild(svgEl("path", { class: "edge-hit" }));
    const line = group.appendChild(svgEl("path", { class: "edge-line" }));
    const weight = group.appendChild(svgEl("text", { class: "edge-weight" }));
    this.edgeLayer.appendChild(group);
    return { group, hit, line, weight };
  }

  private renderPreview(graph: Graph, view: ViewState): void {
    const preview = view.edgePreview;
    const source = preview ? graph.getNode(preview.from) : undefined;
    if (!preview || !source) {
      this.previewLine.setAttribute("visibility", "hidden");
      return;
    }
    const target = view.dropTarget !== null ? graph.getNode(view.dropTarget) : undefined;
    const geometry = edgeGeometry(source, target ?? preview.to, {
      trimStart: NODE_RADIUS,
      trimEnd: target ? NODE_RADIUS + (graph.directed ? ARROW_LENGTH : 0) : 0,
      curved: false,
    });
    this.previewLine.setAttribute("d", geometry.path);
    this.previewLine.setAttribute("visibility", "visible");
    if (graph.directed) this.previewLine.setAttribute("marker-end", "url(#arrowhead)");
    else this.previewLine.removeAttribute("marker-end");
  }

  private addArrowMarker(): void {
    const defs = this.svg.querySelector("defs") ?? this.svg.appendChild(svgEl("defs"));
    // The path ends where the arrow starts (refX = 0); the tip touches the node border.
    // fill="context-stroke" makes the arrow take the color of the edge it is on.
    const marker = svgEl("marker", {
      id: "arrowhead",
      viewBox: `0 0 ${ARROW_LENGTH} 10`,
      refX: 0,
      refY: 5,
      markerWidth: ARROW_LENGTH,
      markerHeight: 10,
      markerUnits: "userSpaceOnUse",
      orient: "auto",
    });
    marker.appendChild(svgEl("path", { d: `M0,0 L${ARROW_LENGTH},5 L0,10 z`, fill: "context-stroke" }));
    defs.appendChild(marker);
  }
}

/** Sets or removes the `data-state` attribute that CSS colors elements by. */
function setState(el: Element, state: string | undefined): void {
  if (state) el.setAttribute("data-state", state);
  else el.removeAttribute("data-state");
}

function removeStale<K>(elements: Map<K, { group: SVGGElement }>, alive: Set<K>): void {
  for (const [id, els] of elements) {
    if (!alive.has(id)) {
      els.group.remove();
      elements.delete(id);
    }
  }
}
