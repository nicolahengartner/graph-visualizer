import { describe, expect, it } from "vitest";
import { edgeGeometry, formatWeight } from "./geometry";

describe("edgeGeometry", () => {
  it("trims a straight edge at both ends", () => {
    const g = edgeGeometry({ x: 0, y: 0 }, { x: 100, y: 0 }, { trimStart: 10, trimEnd: 20, curved: false });
    expect(g.path).toBe("M10,0 L80,0");
    expect(g.label).toEqual({ x: 50, y: 0 });
  });

  it("bends opposite directions to opposite sides", () => {
    const opts = { trimStart: 0, trimEnd: 0, curved: true };
    const ab = edgeGeometry({ x: 0, y: 0 }, { x: 100, y: 0 }, opts);
    const ba = edgeGeometry({ x: 100, y: 0 }, { x: 0, y: 0 }, opts);
    expect(ab.label.x).toBeCloseTo(50);
    expect(Math.sign(ab.label.y)).toBe(-Math.sign(ba.label.y));
    expect(ab.label.y).not.toBe(0);
  });

  it("degrades gracefully when nodes overlap", () => {
    const g = edgeGeometry({ x: 0, y: 0 }, { x: 5, y: 0 }, { trimStart: 10, trimEnd: 10, curved: false });
    expect(g.path).toBe("M2.5,0");
  });
});

describe("formatWeight", () => {
  it("keeps integers and rounds decimals", () => {
    expect(formatWeight(4)).toBe("4");
    expect(formatWeight(-3)).toBe("-3");
    expect(formatWeight(1.23456)).toBe("1.23");
  });
});
