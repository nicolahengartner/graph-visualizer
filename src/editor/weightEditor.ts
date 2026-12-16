import type { Point } from "../render/geometry";

/**
 * Small text input that floats over the canvas to edit an edge weight.
 * Enter or blur commits, Escape cancels.
 */
export class WeightEditor {
  private input: HTMLInputElement | null = null;

  constructor(private readonly container: HTMLElement) {}

  get isOpen(): boolean {
    return this.input !== null;
  }

  open(position: Point, initial: number, onCommit: (weight: number) => void): void {
    this.close();

    const input = document.createElement("input");
    input.className = "weight-input";
    input.type = "text";
    input.inputMode = "decimal";
    input.value = String(initial);
    input.style.left = `${position.x}px`;
    input.style.top = `${position.y}px`;
    input.setAttribute("aria-label", "Edge weight");

    let done = false;
    const finish = (commit: boolean): void => {
      if (done) return;
      if (commit) {
        const weight = parseWeight(input.value);
        if (weight === null) {
          // Keep the editor open on Enter; on blur, discard the invalid value.
          if (document.activeElement === input) {
            input.classList.add("is-invalid");
            return;
          }
        } else {
          onCommit(weight);
        }
      }
      done = true;
      this.close();
    };

    input.addEventListener("keydown", (e) => {
      e.stopPropagation(); // don't trigger global shortcuts like Delete
      if (e.key === "Enter") finish(true);
      else if (e.key === "Escape") finish(false);
    });
    input.addEventListener("input", () => input.classList.remove("is-invalid"));
    input.addEventListener("blur", () => finish(true));

    this.container.appendChild(input);
    this.input = input;
    input.focus();
    input.select();
  }

  close(): void {
    const input = this.input;
    this.input = null;
    input?.remove();
  }
}

/** Parses "3", "-2", "1.5" or "1,5". Returns null for anything else. */
export function parseWeight(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (normalized === "") return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}
