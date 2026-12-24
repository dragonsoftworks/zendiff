// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { ErrorHandler } from "@angular/core";
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import type { DswHintStore } from "./hint-panel.component";
import {
  DSW_HINT_PANEL,
  DSW_HINT_STORE,
  HintPanelComponent,
} from "./hint-panel.component";
import { element, found } from "../../util/dom.testing";

@Component({
  imports: [DSW_HINT_PANEL],
  template: `
    <dsw-hint-panel
      [hintId]="id"
      [heading]="heading"
      [icon]="icon()"
      (dismissed)="dismissals.set(dismissals() + 1)"
    >
      {{ text }}
      @if (withAction()) {
        <button dswHintAction type="button" class="act">{{ label }}</button>
      }
    </dsw-hint-panel>
  `,
})
class Host {
  readonly id = "inbox-filters";
  readonly heading = "Filter the inbox";
  readonly text = "Type a repository name.";
  readonly label = "Show me";
  readonly icon = signal<"info" | "keyboard">("info");
  readonly withAction = signal(true);
  readonly dismissals = signal(0);
}

interface Setup {
  el: HTMLElement;
  host: Host;
  errors: ReturnType<typeof vi.fn>;
  settle: () => Promise<void>;
}

async function render(
  store: Partial<DswHintStore> = {},
  answered = true,
): Promise<Setup> {
  const errors = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      { provide: ErrorHandler, useValue: { handleError: errors } },
      {
        provide: DSW_HINT_STORE,
        useValue: {
          isDismissed: () => Promise.resolve(false),
          dismiss: () => Promise.resolve(),
          ...store,
        } satisfies DswHintStore,
      },
    ],
  });
  const fixture = TestBed.createComponent(Host);
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    const hint = fixture.debugElement.query(By.directive(HintPanelComponent));
    if (answered && hint.componentInstance instanceof HintPanelComponent) {
      await hint.componentInstance.ready;
    }
    if (answered) await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  const el = element(fixture.nativeElement);
  return { el, host: fixture.componentInstance, errors, settle };
}

const panel = (el: HTMLElement): Element | null => el.querySelector(".panel");

describe("HintPanelComponent", () => {
  it("shows icon, heading, text and action, and a dismiss button", async () => {
    const { el } = await render();
    expect(panel(el)?.getAttribute("aria-label")).toBe("Filter the inbox");
    expect(el.querySelector(".title")?.textContent).toBe("Filter the inbox");
    expect(el.querySelector(".text")?.textContent).toContain(
      "Type a repository name.",
    );
    expect(el.querySelector(".act")?.textContent).toBe("Show me");
    expect(el.querySelector("button.dismiss")?.getAttribute("aria-label")).toBe(
      "Dismiss",
    );
    expect(el.querySelectorAll("svg")).toHaveLength(2);
  });

  it("works without an action", async () => {
    const { el, host, settle } = await render();
    host.withAction.set(false);
    await settle();
    expect(el.querySelector(".act")).toBeNull();
    expect(el.querySelectorAll("button")).toHaveLength(1);
  });

  it("takes another icon", async () => {
    const { el, host, settle } = await render();
    host.icon.set("keyboard");
    await settle();
    expect(panel(el)).not.toBeNull();
  });
});

describe("HintPanelComponent store", () => {
  it("stays hidden when the store says it was dismissed", async () => {
    const { el } = await render({ isDismissed: () => Promise.resolve(true) });
    expect(panel(el)).toBeNull();
  });

  it("stays hidden until the store has answered", async () => {
    const { el } = await render(
      { isDismissed: () => new Promise(() => undefined) },
      false,
    );
    expect(panel(el)).toBeNull();
  });

  it("shows the hint and reports when the store cannot be read", async () => {
    const failure = new Error("unreadable");
    const { el, errors } = await render({
      isDismissed: () => Promise.reject(failure),
    });
    expect(panel(el)).not.toBeNull();
    expect(errors).toHaveBeenCalledWith(failure);
  });

  it("hides at once on dismiss, emits and remembers it by id", async () => {
    const dismiss = vi.fn(() => Promise.resolve());
    const { el, host, settle } = await render({ dismiss });
    el.querySelector<HTMLButtonElement>("button.dismiss")?.click();
    await settle();
    expect(panel(el)).toBeNull();
    expect(host.dismissals()).toBe(1);
    expect(dismiss).toHaveBeenCalledWith("inbox-filters");
  });

  it("brings the hint back and reports when remembering fails", async () => {
    const failure = new Error("store down");
    const { el, errors, settle } = await render({
      dismiss: () => Promise.reject(failure),
    });
    el.querySelector<HTMLButtonElement>("button.dismiss")?.click();
    await settle();
    expect(panel(el)).not.toBeNull();
    expect(errors).toHaveBeenCalledWith(failure);
  });

  it("keeps dismissals in memory with the default store", async () => {
    const store = TestBed.inject(DSW_HINT_STORE);
    expect(await store.isDismissed("a")).toBe(false);
    await store.dismiss("a");
    expect(await store.isDismissed("a")).toBe(true);
    expect(await store.isDismissed("b")).toBe(false);
  });
});

describe("HintPanelComponent out of sight", () => {
  it("takes no room before the store has answered and after a dismissal", async () => {
    const waiting = await render(
      { isDismissed: () => new Promise<boolean>(() => undefined) },
      false,
    );
    const display = (el: HTMLElement): string =>
      getComputedStyle(found(el, "dsw-hint-panel", HTMLElement)).display;
    expect(display(waiting.el)).toBe("none");
    TestBed.resetTestingModule();
    const { el, settle } = await render();
    expect(display(el)).toBe("block");
    found(el, ".dismiss", HTMLElement).click();
    await settle();
    expect(display(el)).toBe("none");
  });
});
