import { describeEvent, type Step } from "../model/events";
import { byId } from "./dom";

/** The "Event log" panel: lists the steps of a run, or an error. */
export class EventLog {
  private readonly list = byId<HTMLOListElement>("log-list");

  showMessage(text: string): void {
    this.list.replaceChildren(item("log-empty", text));
  }

  showSteps(algorithmName: string, steps: Step[]): void {
    const eventCount = steps.reduce((sum, step) => sum + step.length, 0);
    const header = item("log-header", `${algorithmName} · ${steps.length} steps · ${eventCount} events`);

    const fragment = document.createDocumentFragment();
    fragment.append(header);
    steps.forEach((step, index) => {
      const li = item("log-step");
      li.dataset.step = String(index);
      li.append(span("log-index", String(index + 1)));

      const events = span("log-events");
      for (const event of step) {
        const line = span("log-event", describeEvent(event));
        line.dataset.type = event.type;
        if (event.note) line.append(span("log-note", event.note));
        events.append(line);
      }
      li.append(events);
      fragment.append(li);
    });
    this.list.replaceChildren(fragment);
    this.list.scrollTop = 0;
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
    this.list.replaceChildren(li);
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
