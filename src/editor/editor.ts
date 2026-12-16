import type { Graph, NodeId } from "../model/graph";
import type { Point } from "../render/geometry";
import { NODE_RADIUS, type Selection, type ViewState } from "../render/svgRenderer";
import type { WeightEditor } from "./weightEditor";

/** Pointer movement (px) below which a press counts as a click, not a drag. */
const DRAG_THRESHOLD = 4;

/** What the pointer is currently doing between pointerdown and pointerup. */
type Gesture =
  | { kind: "press-canvas"; start: Point; moved: boolean }
  | { kind: "press-node"; node: NodeId; start: Point; offset: Point }
  | { kind: "draw-edge"; from: NodeId }
  | { kind: "move-node"; node: NodeId; offset: Point };

export interface EditorOptions {
  graph: Graph;
  svg: SVGSVGElement;
  weightEditor: WeightEditor;
  /** Returns where an edge's weight label is drawn. */
  labelPosition: (edgeId: number) => Point | undefined;
  /** Called whenever the view state changes and the canvas must be redrawn. */
  requestRender: () => void;
}

/**
 * Mouse and keyboard editing of the graph:
 *
 * - click on empty canvas      add node
 * - drag from a node           add edge (release on another node)
 * - Shift + drag a node        move node
 * - click a node/edge          select it
 * - double-click an edge       edit weight
 * - Delete / Backspace         delete selection
 * - right-click a node/edge    delete it
 * - Escape                     cancel drag / clear selection
 */
export class Editor {
  private gesture: Gesture | null = null;
  private _locked = false;

  readonly view: ViewState = { selection: null, edgePreview: null, dropTarget: null };

  constructor(private readonly options: EditorOptions) {
    const { svg, graph } = options;
    svg.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    svg.addEventListener("dblclick", (e) => this.onDoubleClick(e));
    svg.addEventListener("contextmenu", (e) => this.onContextMenu(e));
    window.addEventListener("pointermove", (e) => this.onPointerMove(e));
    window.addEventListener("pointerup", (e) => this.onPointerUp(e));
    window.addEventListener("pointercancel", () => this.cancelGesture());
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.onKeyUp(e));
    window.addEventListener("blur", () => svg.classList.remove("is-shift"));

    // Drop the selection if the selected element disappears.
    graph.subscribe(() => {
      const sel = this.view.selection;
      if (!sel) return;
      const exists = sel.kind === "node" ? graph.getNode(sel.id) : graph.getEdge(sel.id);
      if (!exists) this.view.selection = null;
    });
  }

  /**
   * Locked while an algorithm run is played back: the graph must not change,
   * so only moving nodes (Shift + drag) is allowed.
   */
  set locked(value: boolean) {
    if (this._locked === value) return;
    this._locked = value;
    if (value) {
      this.cancelGesture();
      this.select(null);
      this.options.weightEditor.close();
    }
    this.options.svg.classList.toggle("is-locked", value);
  }

  get locked(): boolean {
    return this._locked;
  }

  // ---------- Pointer ----------

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    // A click while the weight input is open only closes it (via blur).
    if (this.options.weightEditor.isOpen) return;
    const point = this.toCanvas(e);

    const nodeId = hitNodeId(e.target);
    if (this._locked && nodeId === null) return;
    if (nodeId !== null) {
      const node = this.options.graph.getNode(nodeId)!;
      this.gesture = {
        kind: "press-node",
        node: nodeId,
        start: point,
        offset: { x: node.x - point.x, y: node.y - point.y },
      };
      e.preventDefault(); // no text selection while dragging
      return;
    }

    const edgeId = hitEdgeId(e.target);
    if (edgeId !== null) {
      this.select({ kind: "edge", id: edgeId });
      return;
    }

    this.gesture = { kind: "press-canvas", start: point, moved: false };
  }

  private onPointerMove(e: PointerEvent): void {
    const gesture = this.gesture;
    if (!gesture) return;
    const point = this.toCanvas(e);

    switch (gesture.kind) {
      case "press-canvas":
        if (distance(point, gesture.start) > DRAG_THRESHOLD) gesture.moved = true;
        break;

      case "press-node":
        if (distance(point, gesture.start) <= DRAG_THRESHOLD) break;
        if (e.shiftKey) {
          this.gesture = { kind: "move-node", node: gesture.node, offset: gesture.offset };
          this.moveNode(gesture.node, point, gesture.offset);
        } else if (this._locked) {
          this.gesture = null;
        } else {
          this.gesture = { kind: "draw-edge", from: gesture.node };
          this.updateEdgePreview(gesture.node, point);
        }
        break;

      case "draw-edge":
        this.updateEdgePreview(gesture.from, point);
        break;

      case "move-node":
        this.moveNode(gesture.node, point, gesture.offset);
        break;
    }
  }

  private onPointerUp(e: PointerEvent): void {
    const gesture = this.gesture;
    if (!gesture) return;
    this.gesture = null;
    const point = this.toCanvas(e);

    switch (gesture.kind) {
      case "press-canvas":
        if (!gesture.moved) {
          const clamped = this.clampToCanvas(point);
          this.options.graph.addNode(clamped.x, clamped.y);
          this.select(null);
        }
        break;

      case "press-node":
        if (!this._locked) this.select({ kind: "node", id: gesture.node });
        break;

      case "draw-edge": {
        const target = this.view.dropTarget;
        this.clearEdgePreview();
        if (target !== null) this.options.graph.addEdge(gesture.from, target);
        break;
      }

      case "move-node":
        break;
    }
  }

  private onDoubleClick(e: MouseEvent): void {
    if (this._locked) return;
    const edgeId = hitEdgeId(e.target);
    if (edgeId === null) return;
    const { graph, weightEditor } = this.options;
    const edge = graph.getEdge(edgeId);
    if (!edge) return;

    // Editing a weight only makes sense in a weighted graph.
    graph.setWeighted(true);
    this.select({ kind: "edge", id: edgeId });

    // Render first so the label position is up to date.
    requestAnimationFrame(() => {
      const position = this.options.labelPosition(edgeId);
      if (!position) return;
      weightEditor.open(position, edge.weight, (weight) => graph.setWeight(edgeId, weight));
    });
  }

  private onContextMenu(e: MouseEvent): void {
    e.preventDefault();
    if (this._locked) return;
    const { graph } = this.options;
    const nodeId = hitNodeId(e.target);
    if (nodeId !== null) {
      graph.removeNode(nodeId);
      return;
    }
    const edgeId = hitEdgeId(e.target);
    if (edgeId !== null) graph.removeEdge(edgeId);
  }

  // ---------- Keyboard ----------

  private onKeyDown(e: KeyboardEvent): void {
    if (e.key === "Shift") this.options.svg.classList.add("is-shift");
    if (this._locked || isTypingTarget(e.target)) return;

    if (e.key === "Delete" || e.key === "Backspace") {
      this.deleteSelection();
      e.preventDefault();
    } else if (e.key === "Escape") {
      this.cancelGesture();
      this.select(null);
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (e.key === "Shift") this.options.svg.classList.remove("is-shift");
  }

  // ---------- Actions ----------

  private select(selection: Selection | null): void {
    this.view.selection = selection;
    this.options.requestRender();
  }

  private deleteSelection(): void {
    const sel = this.view.selection;
    if (!sel) return;
    if (sel.kind === "node") this.options.graph.removeNode(sel.id);
    else this.options.graph.removeEdge(sel.id);
  }

  private moveNode(id: NodeId, point: Point, offset: Point): void {
    const target = this.clampToCanvas({ x: point.x + offset.x, y: point.y + offset.y });
    this.options.graph.moveNode(id, target.x, target.y);
  }

  private updateEdgePreview(from: NodeId, point: Point): void {
    const target = this.nodeAt(point);
    const valid = target !== null && this.options.graph.canAddEdge(from, target);
    this.view.edgePreview = { from, to: point };
    this.view.dropTarget = valid ? target : null;
    this.options.requestRender();
  }

  private clearEdgePreview(): void {
    this.view.edgePreview = null;
    this.view.dropTarget = null;
    this.options.requestRender();
  }

  private cancelGesture(): void {
    if (this.gesture?.kind === "draw-edge") this.clearEdgePreview();
    this.gesture = null;
  }

  // ---------- Geometry ----------

  /** Topmost node whose circle contains `point`. */
  private nodeAt(point: Point): NodeId | null {
    const nodes = this.options.graph.nodes;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i]!;
      if (distance(node, point) <= NODE_RADIUS) return node.id;
    }
    return null;
  }

  private toCanvas(e: { clientX: number; clientY: number }): Point {
    const rect = this.options.svg.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private clampToCanvas(point: Point): Point {
    const rect = this.options.svg.getBoundingClientRect();
    const pad = NODE_RADIUS + 2;
    return {
      x: Math.round(clamp(point.x, pad, Math.max(pad, rect.width - pad))),
      y: Math.round(clamp(point.y, pad, Math.max(pad, rect.height - pad))),
    };
  }
}

function hitNodeId(target: EventTarget | null): NodeId | null {
  const el = (target as Element | null)?.closest?.("[data-node-id]");
  return el ? Number(el.getAttribute("data-node-id")) : null;
}

function hitEdgeId(target: EventTarget | null): number | null {
  const el = (target as Element | null)?.closest?.("[data-edge-id]");
  return el ? Number(el.getAttribute("data-edge-id")) : null;
}

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
