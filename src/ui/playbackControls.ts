import { delayForSpeed, type Player, type PlayerState } from "../player/player";
import { byId } from "./dom";

/** Wires the "Playback" panel and keyboard shortcuts to the player. */
export class PlaybackControls {
  private readonly reset = byId<HTMLButtonElement>("btn-reset");
  private readonly back = byId<HTMLButtonElement>("btn-back");
  private readonly play = byId<HTMLButtonElement>("btn-play");
  private readonly forward = byId<HTMLButtonElement>("btn-forward");
  private readonly speed = byId<HTMLInputElement>("speed");
  private readonly speedValue = byId<HTMLOutputElement>("speed-value");
  private readonly current = byId("step-current");
  private readonly total = byId("step-total");

  constructor(private readonly player: Player) {
    this.reset.addEventListener("click", () => player.reset());
    this.back.addEventListener("click", () => player.stepBack());
    this.play.addEventListener("click", () => player.toggle());
    this.forward.addEventListener("click", () => player.stepForward());

    this.speed.disabled = false;
    this.speed.addEventListener("input", () => this.applySpeed());
    this.applySpeed();

    window.addEventListener("keydown", (e) => this.onKeyDown(e));
  }

  /** Called whenever the player state changes. */
  update(state: PlayerState): void {
    const loaded = state.total > 0;
    this.reset.disabled = !loaded || state.index === 0;
    this.back.disabled = !loaded || state.index === 0;
    this.forward.disabled = !loaded || state.index === state.total;
    this.play.disabled = !loaded;

    this.play.classList.toggle("is-playing", state.playing);
    const label = state.playing ? "Pause (Space)" : "Play (Space)";
    this.play.title = label;
    this.play.setAttribute("aria-label", label);

    this.current.textContent = String(state.index);
    this.total.textContent = String(state.total);
  }

  private applySpeed(): void {
    const value = Number(this.speed.value);
    this.player.setSpeed(value);
    const delay = delayForSpeed(value);
    // Color transitions must finish before the next step, or the animation lags behind.
    const transition = Math.min(160, Math.round(delay * 0.6));
    document.documentElement.style.setProperty("--state-transition", `${transition}ms ease`);
    const stepsPerSecond = 1000 / delay;
    this.speedValue.value = `${stepsPerSecond < 10 ? stepsPerSecond.toFixed(1) : Math.round(stepsPerSecond)} steps/s`;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    // Leave keys to text fields and selects. On a slider (e.g. speed) only Space
    // is ours; arrows, Home and End still move the slider.
    const isSlider = target instanceof HTMLInputElement && target.type === "range";
    const isFormField =
      target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement;
    if (isFormField && !(isSlider && e.key === " ")) return;
    if (!this.player.loaded) return;

    const actions: Record<string, () => void> = {
      " ": () => this.player.toggle(),
      ArrowRight: () => this.player.stepForward(),
      ArrowLeft: () => this.player.stepBack(),
      Home: () => this.player.reset(),
      End: () => this.player.seek(Number.MAX_SAFE_INTEGER),
    };
    const action = actions[e.key];
    if (action) {
      e.preventDefault(); // e.g. Space would also "click" a focused button
      action();
    }
  }
}
