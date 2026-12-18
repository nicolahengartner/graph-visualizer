import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Step } from "../model/events";
import { delayForSpeed, FASTEST_DELAY_MS, Player, SLOWEST_DELAY_MS, type PlayerState } from "./player";

const steps: Step[] = [0, 1, 2, 3].map((node) => [{ type: "visit", node }]);

describe("Player", () => {
  let player: Player;
  let last: PlayerState;

  beforeEach(() => {
    vi.useFakeTimers();
    player = new Player((state) => (last = state));
    player.load(steps);
    player.setSpeed(100); // FASTEST_DELAY_MS per step
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts paused at step 0", () => {
    expect(last).toMatchObject({ index: 0, total: 4, playing: false });
  });

  it("plays to the end and stops", () => {
    player.play();
    vi.advanceTimersByTime(FASTEST_DELAY_MS * 2);
    expect(last).toMatchObject({ index: 2, playing: true });
    vi.advanceTimersByTime(FASTEST_DELAY_MS * 10);
    expect(last).toMatchObject({ index: 4, playing: false });
  });

  it("replays from the start when play is pressed at the end", () => {
    player.seek(4);
    player.play();
    expect(last).toMatchObject({ index: 0, playing: true });
  });

  it("pauses when stepping manually", () => {
    player.play();
    player.stepForward();
    expect(last).toMatchObject({ index: 1, playing: false });
    vi.advanceTimersByTime(FASTEST_DELAY_MS * 10);
    expect(last.index).toBe(1);
  });

  it("stops at the end when seeking there during playback", () => {
    player.play();
    vi.advanceTimersByTime(FASTEST_DELAY_MS);
    player.seek(4);
    vi.advanceTimersByTime(FASTEST_DELAY_MS * 10);
    expect(last).toMatchObject({ index: 4, total: 4, playing: false });
    expect(last.snapshot).toBeDefined();
  });

  it("keeps playing after seeking to an earlier step", () => {
    player.play();
    vi.advanceTimersByTime(FASTEST_DELAY_MS * 3);
    player.seek(1);
    vi.advanceTimersByTime(FASTEST_DELAY_MS);
    expect(last).toMatchObject({ index: 2, playing: true });
  });

  it("clamps stepping at both ends", () => {
    player.stepBack();
    expect(last.index).toBe(0);
    player.seek(99);
    expect(last.index).toBe(4);
    player.stepForward();
    expect(last.index).toBe(4);
  });

  it("shows the snapshot of the current step", () => {
    player.seek(2);
    expect([...last.snapshot.active]).toEqual([1]);
    player.reset();
    expect(last.snapshot.nodes.size).toBe(0);
  });

  it("does nothing when nothing is loaded", () => {
    player.unload();
    player.play();
    expect(last).toMatchObject({ index: 0, total: 0, playing: false });
  });
});

describe("delayForSpeed", () => {
  it("goes exponentially from slowest to fastest", () => {
    expect(delayForSpeed(0)).toBeCloseTo(SLOWEST_DELAY_MS);
    expect(delayForSpeed(100)).toBeCloseTo(FASTEST_DELAY_MS);
    expect(delayForSpeed(50)).toBeCloseTo(Math.sqrt(SLOWEST_DELAY_MS * FASTEST_DELAY_MS));
  });
});
