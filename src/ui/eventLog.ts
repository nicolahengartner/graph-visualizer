import { describeEvent, type Step } from "../model/events";
import type { EdgeId } from "../model/graph";
import { byId } from "./dom";

/**
 * The "Event log" panel: lists the steps of a run, or an error.
 * The step being shown is highlighted; clicking a step jumps to it.
 */
export class EventLog {
  private readonly list = byId<HTMLOListElement>("log-list");
  private stepItems: HTMLLIElement[] = [];
  private currentItem: HTMLLIElement | null = null;

  /** @param onSelectStep called with the number of steps to show (1 = after the first step). */
  constructor(onSelectStep: (stepCount: number) => void) {
    this.list.addEventListener("click", (e) => {
      const li = (e.target as Element).closest<HTMLLIElement>(".log-step");
      if (li) onSelectStep(Number(li.dataset.step) + 1);
    });
  }

  showMessage(text: string): void {
    this.replace(item("log-empty", text));
  }

  /**
   * Highlights the step that was applied last (stepCount = number of applied steps).
   *
   * The log follows the current step only while it is in view: if the user
   * scrolled away to read earlier steps, the log stays where it is.
   */
  highlight(stepCount: number): void {
    const previous = this.currentItem;
    const follow = previous === null || this.isInView(previous);

    previous?.classList.remove("is-current");
    this.currentItem = this.stepItems[stepCount - 1] ?? null;
    this.currentItem?.classList.add("is-current");

    if (stepCount === 0) this.list.scrollTop = 0;
    else if (this.currentItem && follow) this.scrollIntoList(this.currentItem);
  }

  private isInView(el: HTMLElement): boolean {
    const list = this.list.getBoundingClientRect();
    const item = el.getBoundingClientRect();
    return item.bottom > list.top && item.top < list.bottom;
  }

  /**
   * Scrolls only the log list, never the page. (Element.scrollIntoView would
   * also scroll the window and pull the user back to the log on every step.)
   */
  private scrollIntoList(el: HTMLElement): void {
    const list = this.list.getBoundingClientRect();
    const item = el.getBoundingClientRect();
    if (item.top < list.top) this.list.scrollTop -= list.top - item.top;
    else if (item.bottom > list.bottom) this.list.scrollTop += item.bottom - list.bottom;
  }

  /** @param edgeName turns an edge id into a readable name, e.g. "2–5" */
  showSteps(algorithmName: string, steps: Step[], edgeName: (id: EdgeId) => string): void {
    const eventCount = steps.reduce((sum, step) => sum + step.length, 0);
    const header = item("log-header", `${algorithmName} · ${steps.length} steps · ${eventCount} events`);

    const fragment = document.createDocumentFragment();
    fragment.append(header);
    const stepItems = steps.map((step, index) => {
      const li = item("log-step");
      li.dataset.step = String(index);
      li.append(span("log-index", String(index + 1)));

      const events = span("log-events");
      for (const event of step) {
        const line = span("log-event", describeEvent(event, edgeName));
        line.dataset.type = event.type;
        if (event.note) line.append(span("log-note", event.note));
        events.append(line);
      }
      li.append(events);
      return li;
    });
    fragment.append(...stepItems);
    this.replace(fragment);
    this.stepItems = stepItems;
  }

  showError(message: string, traceback?: string): void {
    const li = item("log-error");
    li.append(span("log-error-title", message));
    if (traceback) {
      const pre = document.createElement("pre");
      pre.className = "log-traceback";
      pre.textContent = traceback;
      li.append(pre);
    }
    this.replace(li);
  }

  private replace(content: Node): void {
    this.list.replaceChildren(content);
    this.list.scrollTop = 0;
    this.stepItems = [];
    this.currentItem = null;
  }
}

function item(className: string, text?: string): HTMLLIElement {
  const li = document.createElement("li");
  li.className = className;
  if (text !== undefined) li.textContent = text;
  return li;
}

function span(className: string, text?: string): HTMLSpanElement {
  const el = document.createElement("span");
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
