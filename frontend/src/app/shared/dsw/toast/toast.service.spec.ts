// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DswToast } from "./toast.service";

@Component({ template: "" })
class Host {}

function setup() {
  vi.useFakeTimers();
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const toast = TestBed.inject(DswToast);
  const flush = (): void => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  const toasts = (): HTMLElement[] =>
    Array.from(document.querySelectorAll("dsw-toast")).filter(
      (el): el is HTMLElement => el instanceof HTMLElement,
    );
  const message = (): string | null | undefined =>
    document.querySelector("dsw-toast .message")?.textContent;
  const action = (): HTMLButtonElement | null => {
    const el = document.querySelector("dsw-toast button.action");
    return el instanceof HTMLButtonElement ? el : null;
  };
  return { toast, flush, toasts, message, action };
}

describe("DswToast actions", () => {
  afterEach(() => {
    document.querySelector(".cdk-overlay-container")?.remove();
    vi.useRealTimers();
  });

  it("resolves true when the action is taken and closes the toast", async () => {
    const { toast, flush, toasts, action } = setup();
    const shown = toast.show({ message: "Message archived", action: "Undo" });
    flush();
    expect(toasts().length).toBe(1);
    const button = action();
    if (!button) throw new Error("no action");
    expect(button.textContent?.trim()).toBe("Undo");
    button.click();
    flush();
    expect(await shown).toBe(true);
    expect(toasts().length).toBe(0);
  });

  it("replaces the old toast with the new one, resolving the old false", async () => {
    const { toast, flush, toasts, message } = setup();
    const first = toast.show({ message: "One", action: "Undo" });
    flush();
    const second = toast.show({ message: "Two" });
    flush();
    expect(await first).toBe(false);
    expect(toasts().length).toBe(1);
    expect(message()).toBe("Two");
    toast.dismiss();
    expect(await second).toBe(false);
    expect(toasts().length).toBe(0);
  });
});

describe("DswToast timeout", () => {
  afterEach(() => {
    document.querySelector(".cdk-overlay-container")?.remove();
    vi.useRealTimers();
  });

  it("times out after 5 s by default and resolves false", async () => {
    const { toast, flush, toasts } = setup();
    const shown = toast.show({ message: "Saved" });
    flush();
    vi.advanceTimersByTime(4999);
    expect(toasts().length).toBe(1);
    vi.advanceTimersByTime(1);
    expect(toasts().length).toBe(0);
    expect(await shown).toBe(false);
  });
});

describe("DswToast dismiss and tone", () => {
  afterEach(() => {
    document.querySelector(".cdk-overlay-container")?.remove();
    vi.useRealTimers();
  });

  it("dismisses on Escape and resolves false", async () => {
    const { toast, flush, toasts } = setup();
    const shown = toast.show({ message: "Saved" });
    flush();
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(toasts().length).toBe(0);
    expect(await shown).toBe(false);
  });

  it("shows an error as an assertive alert", async () => {
    const { toast, flush } = setup();
    const shown = toast.show({ message: "Could not save", error: true });
    flush();
    const alert = document.querySelector("dsw-toast [role='alert']");
    expect(alert?.getAttribute("aria-live")).toBe("assertive");
    toast.dismiss();
    expect(await shown).toBe(false);
  });

  it("never steals focus from the page", async () => {
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    const { toast, flush, toasts } = setup();
    const shown = toast.show({ message: "Saved" });
    flush();
    expect(toasts().length).toBe(1);
    expect(document.activeElement).toBe(outside);
    toast.dismiss();
    expect(await shown).toBe(false);
    outside.remove();
  });
});

describe("DswToast that stays", () => {
  afterEach(() => {
    document.querySelector(".cdk-overlay-container")?.remove();
    vi.useRealTimers();
  });

  it.each([
    ["an error", { message: "Could not save", error: true }],
    ["a toast with an action", { message: "Archived", action: "Undo" }],
  ])("keeps %s until its Dismiss button is pressed", async (_, options) => {
    const { toast, flush, toasts } = setup();
    const shown = toast.show(options);
    flush();
    vi.advanceTimersByTime(60_000);
    expect(toasts().length).toBe(1);
    const dismiss = toasts()[0]?.querySelector<HTMLElement>("button.dismiss");
    expect(dismiss?.getAttribute("aria-label")).toBe("Dismiss");
    dismiss?.click();
    expect(toasts().length).toBe(0);
    expect(await shown).toBe(false);
  });

  it("times one out when asked to, and draws no Dismiss button on a passing toast", async () => {
    const { toast, flush, toasts } = setup();
    const shown = toast.show({
      message: "Archived",
      action: "Undo",
      duration: 9,
    });
    flush();
    expect(toasts()[0]?.querySelector("button.dismiss")).toBeNull();
    vi.advanceTimersByTime(9);
    expect(toasts().length).toBe(0);
    expect(await shown).toBe(false);
  });

  it("makes an error look like one", async () => {
    const { toast, flush, toasts } = setup();
    const marked = (): boolean | undefined =>
      toasts()[0]?.querySelector(".toast")?.classList.contains("is-error");
    const saved = toast.show({ message: "Saved" });
    flush();
    expect(marked()).toBe(false);
    const failed = toast.show({ message: "Could not save", error: true });
    flush();
    expect(marked()).toBe(true);
    toast.dismiss();
    expect(await Promise.all([saved, failed])).toEqual([false, false]);
  });
});
