export interface Point {
  x: number;
  y: number;
}

export interface EdgeGeometry {
  /** SVG path data. */
  path: string;
  /** Where the weight label sits (midpoint of the path). */
  label: Point;
}

export interface EdgeGeometryOptions {
  /** Distance cut off at the start, usually the node radius. */
  trimStart: number;
  /** Distance cut off at the end: node radius, plus arrow length for directed edges. */
  trimEnd: number;
  /**
   * Bend the edge to the left (seen from source to target). Used when a
   * directed graph has edges in both directions, so they don't overlap.
   */
  curved: boolean;
}

const CURVE_FACTOR = 0.18;
const MAX_CURVE_OFFSET = 48;

/**
 * Computes the path of an edge between two node centers. The path is a
 * straight line or a quadratic Bézier curve, trimmed at both ends so it starts
 * and stops at the node borders.
 */
export function edgeGeometry(a: Point, b: Point, options: EdgeGeometryOptions): EdgeGeometry {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);

  if (length <= options.trimStart + options.trimEnd) {
    // Nodes overlap: nothing sensible to draw.
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return { path: `M${fmt(mid.x)},${fmt(mid.y)}`, label: mid };
  }

  if (!options.curved) {
    const ux = dx / length;
    const uy = dy / length;
    const start = { x: a.x + ux * options.trimStart, y: a.y + uy * options.trimStart };
    const end = { x: b.x - ux * options.trimEnd, y: b.y - uy * options.trimEnd };
    return {
      path: `M${fmt(start.x)},${fmt(start.y)} L${fmt(end.x)},${fmt(end.y)}`,
      label: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }

  // Control point: perpendicular offset from the midpoint. The normal flips
  // with the direction, so a→b and b→a bend to opposite sides.
  const offset = Math.min(length * CURVE_FACTOR, MAX_CURVE_OFFSET);
  const control = {
    x: (a.x + b.x) / 2 + (dy / length) * offset,
    y: (a.y + b.y) / 2 - (dx / length) * offset,
  };
  const start = moveTowards(a, control, options.trimStart);
  const end = moveTowards(b, control, options.trimEnd);
  return {
    path: `M${fmt(start.x)},${fmt(start.y)} Q${fmt(control.x)},${fmt(control.y)} ${fmt(end.x)},${fmt(end.y)}`,
    // Point of the curve at t = 0.5
    label: {
      x: 0.25 * a.x + 0.5 * control.x + 0.25 * b.x,
      y: 0.25 * a.y + 0.5 * control.y + 0.25 * b.y,
    },
  };
}

function moveTowards(from: Point, to: Point, distance: number): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: from.x + (dx / length) * distance, y: from.y + (dy / length) * distance };
}

function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** Formats an edge weight for display: integers as is, decimals with up to 2 places. */
export function formatWeight(weight: number): string {
  return Number.isInteger(weight) ? String(weight) : String(Math.round(weight * 100) / 100);
}
