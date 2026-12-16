import { describe, expect, it } from "vitest";
import type { Step } from "../model/events";
import { buildSnapshots } from "./snapshot";

const steps: Step[] = [
  [{ type: "discover", node: 0 }, { type: "set_label", node: 0, value: 0 }],
  [{ type: "visit", node: 0 }],
  [{ type: "consider", edge: 3 }],
  [{ type: "select_edge", edge: 3 }, { type: "discover", node: 1 }, { type: "set_label", node: 1, value: null }],
  [{ type: "deselect_edge", edge: 3 }, { type: "reject_edge", edge: 4 }, { type: "set_label", node: 1, value: 7 }],
];

describe("buildSnapshots", () => {
  const snapshots = buildSnapshots(steps);

  it("has one state per step plus the empty start state", () => {
    expect(snapshots).toHaveLength(steps.length + 1);
    expect(snapshots[0]!.nodes.size).toBe(0);
  });

  it("applies node states and labels", () => {
    expect(snapshots[1]!.nodes.get(0)).toBe("discovered");
    expect(snapshots[2]!.nodes.get(0)).toBe("visited");
    expect(snapshots[4]!.labels.get(1)).toBeNull();
    expect(snapshots[5]!.labels.get(1)).toBe(7);
  });

  it("keeps 'consider' and 'active' only for their own step", () => {
    expect([...snapshots[2]!.active]).toEqual([0]);
    expect(snapshots[3]!.active.size).toBe(0);
    expect([...snapshots[3]!.considered]).toEqual([3]);
    expect(snapshots[4]!.considered.size).toBe(0);
  });

  it("selects, deselects and rejects edges", () => {
    expect(snapshots[4]!.edges.get(3)).toBe("selected");
    expect(snapshots[5]!.edges.has(3)).toBe(false);
    expect(snapshots[5]!.edges.get(4)).toBe("rejected");
  });

  it("does not modify earlier snapshots", () => {
    expect(snapshots[1]!.nodes.get(0)).toBe("discovered");
    expect(snapshots[4]!.edges.get(3)).toBe("selected");
  });
});
