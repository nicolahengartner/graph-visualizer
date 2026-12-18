import type { Step } from "../model/events";
import { buildSnapshots, EMPTY_SNAPSHOT, type Snapshot } from "./snapshot";

/** Delay between steps at the slowest and fastest speed. */
export const SLOWEST_DELAY_MS = 2000;
export const FASTEST_DELAY_MS = 10;

/**
 * Maps a slider position (0..100) to a delay between steps. The scale is
 * exponential, so the slider feels even from "slow" to "very fast".
 */
export function delayForSpeed(speed: number): number {
  const t = Math.min(100, Math.max(0, speed)) / 100;
  return SLOWEST_DELAY_MS * (FASTEST_DELAY_MS / SLOWEST_DELAY_MS) ** t;
}

export interface PlayerState {
  /** Number of steps applied: 0 = start state, total = finished. */
  index: number;
  total: number;
  playing: boolean;
  snapshot: Snapshot;
}

/**
 * Plays back the steps of an algorithm run. Knows nothing about the DOM:
 * it only moves an index over precomputed snapshots and reports changes.
 */
export class Player {
  private snapshots: Snapshot[] = [EMPTY_SNAPSHOT];
  private index = 0;
  private playing = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private delay = delayForSpeed(40);

  constructor(private readonly onChange: (state: PlayerState) => void) {}

  get state(): PlayerState {
    return {
      index: this.index,
      total: this.snapshots.length - 1,
      playing: this.playing,
      snapshot: this.snapshots[this.index]!,
    };
  }

  get loaded(): boolean {
    return this.snapshots.length > 1;
  }

  /** Loads a new run and starts at the beginning (paused). */
  load(steps: Step[]): void {
    this.stopTimer();
    this.snapshots = buildSnapshots(steps);
    this.index = 0;
    this.playing = false;
    this.emit();
  }

  /** Removes the run; the graph shows no algorithm state anymore. */
  unload(): void {
    this.load([]);
  }

  play(): void {
    if (!this.loaded || this.playing) return;
    if (this.index >= this.state.total) this.index = 0; // replay from the start
    this.playing = true;
    this.emit();
    this.scheduleNext();
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    this.stopTimer();
    this.emit();
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  stepForward(): void {
    this.pause();
    this.seek(this.index + 1);
  }

  stepBack(): void {
    this.pause();
    this.seek(this.index - 1);
  }

  reset(): void {
    this.pause();
    this.seek(0);
  }

  /** Jumps to the state after `index` steps. Playback continues from there, unless it is the end. */
  seek(index: number): void {
    const total = this.state.total;
    const clamped = Math.min(total, Math.max(0, index));
    if (clamped === this.index) return;
    this.index = clamped;
    if (this.index >= total && this.playing) {
      this.playing = false;
      this.stopTimer();
    }
    this.emit();
  }

  /** Speed from 0 (slow) to 100 (very fast). Takes effect immediately. */
  setSpeed(speed: number): void {
    this.delay = delayForSpeed(speed);
    if (this.playing) {
      this.stopTimer();
      this.scheduleNext();
    }
  }

  private scheduleNext(): void {
    this.timer = setTimeout(() => {
      const total = this.state.total;
      // Never move past the last step, even if the index was changed meanwhile.
      this.index = Math.min(this.index + 1, total);
      if (this.index >= total) this.playing = false;
      this.emit();
      if (this.playing) this.scheduleNext();
    }, this.delay);
  }

  private stopTimer(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private emit(): void {
    this.onChange(this.state);
  }
}
