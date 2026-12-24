// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { FocusMonitor } from "@angular/cdk/a11y";
import { Component, ErrorHandler } from "@angular/core";
import { MatTooltip } from "@angular/material/tooltip";
import { By } from "@angular/platform-browser";
import { TestBed } from "@angular/core/testing";
import { DSW_COPIED_MS, CopyButtonComponent } from "./copy-button.component";
import { element, found, host } from "../../util/dom.testing";

function setup(inputs: Record<string, unknown>) {
  vi.useFakeTimers();
  const fixture = TestBed.createComponent(CopyButtonComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  const el = host(fixture);
  const button = (): HTMLButtonElement => {
    return found(el, "button", HTMLButtonElement);
  };
  const icon = (): string | null =>
    el.querySelector("svg path")?.getAttribute("d") ?? null;
  const name = (): string =>
    el.querySelector(".name")?.textContent.trim() ?? "";
  const live = (): string =>
    el.querySelector(".live")?.textContent.trim() ?? "";
  const flush = (): void => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  return { fixture, flush, el, button, icon, name, live };
}

@Component({
  imports: [CopyButtonComponent, MatTooltip],
  template: `<dsw-copy-button [text]="text" [matTooltip]="tip" />`,
})
class TooltipHost {
  readonly text = "abc";
  readonly tip = "Copy link";
}

let write: ReturnType<typeof vi.fn>;
let handled: ReturnType<typeof vi.fn>;

beforeEach(() => {
  handled = vi.fn();
  TestBed.configureTestingModule({
    providers: [{ provide: ErrorHandler, useValue: { handleError: handled } }],
  });
  write = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: write },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CopyButtonComponent", () => {
  it("idle: a quiet icon button named Copy, nothing announced", () => {
    const { fixture, flush, button, name, live } = setup({ text: "abc" });
    flush();
    expect(button().classList.contains("dsw-button-quiet")).toBe(true);
    expect(button().classList.contains("dsw-button-icon")).toBe(true);
    expect(name()).toBe("Copy");
    expect(button().getAttribute("aria-labelledby")).toBeTruthy();
    expect(live()).toBe("");
    expect(
      fixture.nativeElement.querySelector(".live")?.getAttribute("aria-live"),
    ).toBe("polite");
  });

  it("idle: label names the button", () => {
    const { flush, name } = setup({ text: "abc", label: "Copy link" });
    flush();
    expect(name()).toBe("Copy link");
  });

  it("shows and announces the app's copied text", async () => {
    const { flush, button, name, live } = setup({
      text: "abc",
      copied: "Link copied",
    });
    flush();
    button().click();
    await vi.advanceTimersByTimeAsync(0);
    flush();
    expect(name()).toBe("Link copied");
    expect(live()).toBe("Link copied");
  });

  it("copies the text, shows the check and announces Copied", async () => {
    const { flush, button, icon, name, live } = setup({ text: "abc" });
    flush();
    const before = icon();
    button().click();
    await vi.advanceTimersByTimeAsync(0);
    flush();
    expect(write).toHaveBeenCalledWith("abc");
    expect(name()).toBe("Copied");
    expect(live()).toBe("Copied");
    expect(icon()).not.toBe(before);
  });

  it("goes back to idle after 2 s", async () => {
    const { flush, button, name, live } = setup({ text: "abc" });
    flush();
    button().click();
    await vi.advanceTimersByTimeAsync(0);
    flush();
    expect(name()).toBe("Copied");
    await vi.advanceTimersByTimeAsync(DSW_COPIED_MS);
    flush();
    expect(name()).toBe("Copy");
    expect(live()).toBe("");
  });
});

describe("CopyButtonComponent outcomes", () => {
  it("a refused copy says Copy failed and stays until the next copy", async () => {
    write.mockRejectedValueOnce(new Error("denied"));
    const { flush, button, name, live } = setup({ text: "abc" });
    flush();
    button().click();
    await vi.advanceTimersByTimeAsync(0);
    flush();
    expect(name()).toBe("Copy failed");
    expect(live()).toBe("Copy failed");
    expect(handled).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(DSW_COPIED_MS * 2);
    flush();
    expect(name()).toBe("Copy failed");
    expect(live()).toBe("Copy failed");
    button().click();
    await vi.advanceTimersByTimeAsync(0);
    flush();
    expect(name()).toBe("Copied");
  });

  it("showing another text starts over", async () => {
    const { fixture, flush, button, name } = setup({ text: "abc" });
    flush();
    button().click();
    await vi.advanceTimersByTimeAsync(0);
    flush();
    expect(name()).toBe("Copied");
    fixture.componentRef.setInput("text", "def");
    flush();
    expect(name()).toBe("Copy");
  });
});

describe("CopyButtonComponent looks", () => {
  it("icon is the idle icon", () => {
    const plain = setup({ text: "abc" });
    plain.flush();
    const linked = setup({ text: "abc", icon: "link" });
    linked.flush();
    expect(linked.icon()).not.toBe(plain.icon());
  });

  it("withText: a secondary button holding all names, showing one", async () => {
    const { flush, button, el } = setup({
      text: "abc",
      label: "Copy link",
      copied: "Link copied",
      withText: true,
    });
    flush();
    const shown = (): string =>
      el.querySelector("button .dsw-reveal-shown")?.textContent.trim() ?? "";
    expect(button().classList.contains("dsw-button-secondary")).toBe(true);
    expect(el.querySelectorAll(".dsw-overlap > .dsw-reveal")).toHaveLength(3);
    expect(shown()).toBe("Copy link");
    button().click();
    await vi.advanceTimersByTimeAsync(0);
    flush();
    expect(shown()).toBe("Link copied");
  });

  it("a matTooltip on the host shows when the button gets keyboard focus", async () => {
    const fixture = TestBed.createComponent(TooltipHost);
    await fixture.whenStable();
    const tooltip = fixture.debugElement
      .query(By.directive(CopyButtonComponent))
      .injector.get(MatTooltip);
    const show = vi.spyOn(tooltip, "show");
    const button = host(fixture).querySelector("button");
    TestBed.inject(FocusMonitor).focusVia(element(button), "keyboard");
    expect(show).toHaveBeenCalled();
  });
});
