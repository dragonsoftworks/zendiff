// Copied from dsw-guidelines presets/angular @ v1.0.0-851-gc7c22e1; do not edit, rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DSW_TOAST_TIMEOUT_MS, ToastComponent } from "./toast.component";

@Component({
  imports: [ToastComponent],
  template: `<dsw-toast
    [message]="message()"
    [action]="action()"
    [duration]="duration()"
    [error]="error()"
    (actionTriggered)="onAction()"
    (dismissed)="onDismiss()"
  />`,
})
class Host {
  readonly message = signal("Saved");
  readonly action = signal("Undo");
  readonly duration = signal(DSW_TOAST_TIMEOUT_MS);
  readonly error = signal(false);
  actions = 0;
  dismissals = 0;

  onAction(): void {
    this.actions++;
  }

  onDismiss(): void {
    this.dismissals++;
  }
}

function setup(duration?: number) {
  vi.useFakeTimers();
  const fixture = TestBed.createComponent(Host);
  if (duration !== undefined) fixture.componentInstance.duration.set(duration);
  const flush = (): void => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  flush();
  const root = (): HTMLElement => {
    const el: unknown = fixture.nativeElement;
    if (!(el instanceof HTMLElement)) throw new Error("no host");
    return el;
  };
  const action = (): HTMLButtonElement | null => {
    const el = root().querySelector("button.action");
    return el instanceof HTMLButtonElement ? el : null;
  };
  const toast = (): HTMLElement => {
    const el = root().querySelector("dsw-toast");
    if (!(el instanceof HTMLElement)) throw new Error("no toast");
    return el;
  };
  return { host: fixture.componentInstance, flush, root, action, toast };
}

function region(root: HTMLElement, selector: string): HTMLElement | null {
  const el = root.querySelector(selector);
  return el instanceof HTMLElement ? el : null;
}

describe("ToastComponent live region", () => {
  afterEach(() => vi.useRealTimers());

  it("is a polite status live region, assertive for errors, with an optional action", () => {
    const { host, flush, root } = setup();
    const status = region(root(), "[role='status']");
    expect(status).not.toBeNull();
    expect(status?.getAttribute("aria-live")).toBe("polite");
    expect(status?.getAttribute("aria-atomic")).toBe("true");
    expect(status?.querySelector(".message")?.textContent).toBe("Saved");
    expect(region(root(), "[role='alert']")).toBeNull();
    expect(region(root(), "button.action")?.getAttribute("type")).toBe(
      "button",
    );
    expect(
      region(root(), "button.action")?.classList.contains("dsw-button-quiet"),
    ).toBe(true);
    expect(
      region(root(), "button.action")?.classList.contains("dsw-button-sm"),
    ).toBe(true);
    expect(region(root(), "button.action")?.textContent?.trim()).toBe("Undo");

    host.error.set(true);
    flush();
    const alert = region(root(), "[role='alert']");
    expect(alert).not.toBeNull();
    expect(alert?.getAttribute("aria-live")).toBe("assertive");
    expect(region(root(), "[role='status']")).toBeNull();

    host.action.set("");
    flush();
    expect(region(root(), "button.action")).toBeNull();
  });

  it("emits the action when its button is clicked", () => {
    const { host, action } = setup();
    const button = action();
    if (!button) throw new Error("no action");
    button.click();
    expect(host.actions).toBe(1);
    expect(host.dismissals).toBe(0);
  });
});

describe("ToastComponent timeout", () => {
  afterEach(() => vi.useRealTimers());

  it("dismisses after the default 5 s timeout", () => {
    const { host, flush } = setup();
    flush();
    vi.advanceTimersByTime(DSW_TOAST_TIMEOUT_MS - 1);
    expect(host.dismissals).toBe(0);
    vi.advanceTimersByTime(1);
    expect(host.dismissals).toBe(1);
  });

  it("keeps the toast while duration is 0", () => {
    const { host, flush } = setup(0);
    flush();
    vi.advanceTimersByTime(DSW_TOAST_TIMEOUT_MS * 10);
    expect(host.dismissals).toBe(0);
  });
});

describe("ToastComponent pause", () => {
  afterEach(() => vi.useRealTimers());

  it("pauses the timeout while hovered and resumes on leave", () => {
    const { host, flush, toast } = setup();
    vi.advanceTimersByTime(2000);
    toast().dispatchEvent(new MouseEvent("mouseenter"));
    flush();
    vi.advanceTimersByTime(10000);
    expect(host.dismissals).toBe(0);
    toast().dispatchEvent(new MouseEvent("mouseleave"));
    flush();
    vi.advanceTimersByTime(2999);
    expect(host.dismissals).toBe(0);
    vi.advanceTimersByTime(1);
    expect(host.dismissals).toBe(1);
  });

  it("pauses the timeout while focused and resumes on focusout", () => {
    const { host, flush, action } = setup();
    vi.advanceTimersByTime(2000);
    const button = action();
    if (!button) throw new Error("no action");
    button.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    flush();
    vi.advanceTimersByTime(10000);
    expect(host.dismissals).toBe(0);
    button.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    flush();
    vi.advanceTimersByTime(2999);
    expect(host.dismissals).toBe(0);
    vi.advanceTimersByTime(1);
    expect(host.dismissals).toBe(1);
  });
});

describe("ToastComponent Escape", () => {
  afterEach(() => vi.useRealTimers());

  it("dismisses on Escape from inside the toast", () => {
    const { host, toast } = setup();
    toast().dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(host.dismissals).toBe(1);
  });

  it("dismisses on Escape from the page", () => {
    const { host } = setup();
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(host.dismissals).toBe(1);
  });

  it("leaves Escape to another open overlay", () => {
    const { host, toast } = setup();
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    document.body.append(dialog);
    dialog.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(host.dismissals).toBe(0);
    dialog.remove();
    toast().dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(host.dismissals).toBe(1);
  });
});
