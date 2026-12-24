// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-23-g1c591ae1; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ButtonDirective } from "../button/button";
import { ErrorMessageComponent } from "./error-message.component";
import { host } from "../../util/dom.testing";

@Component({
  imports: [ErrorMessageComponent],
  template: `<dsw-error-message [message]="text"
    ><span class="extra"></span
  ></dsw-error-message>`,
})
class ProjectionHost {
  protected readonly text = "Missing scope.";
}

@Component({
  imports: [ButtonDirective, ErrorMessageComponent],
  template: `
    <dsw-error-message
      class="stacked"
      message="Failed."
      i18n-message="@@test.error-message.1"
      action="retry"
    >
      <button
        i18n="@@test.error-message.2"
        dswErrorActions
        dswButton="quiet"
        type="button"
        class="extra"
      >
        Dismiss
      </button>
    </dsw-error-message>
    <dsw-error-message
      class="inline"
      message="Failed."
      i18n-message="@@test.error-message.3"
      action="retry"
      inline
    >
      <button
        i18n="@@test.error-message.4"
        dswErrorActions
        dswButton="quiet"
        type="button"
        class="extra"
      >
        Dismiss
      </button>
    </dsw-error-message>
  `,
})
class LayoutHost {}

async function render(inputs: Record<string, unknown>): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(ErrorMessageComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  return host(fixture);
}

describe("ErrorMessageComponent", () => {
  it("shows the message as an alert, with the wait when the server sent Retry-After", async () => {
    const el = await render({ message: "Slow down.", retryAfterSeconds: 30 });
    expect(el.querySelector("[role=alert]")?.textContent).toContain(
      "Slow down.",
    );
    expect(el.textContent).toContain("Try again in 30 seconds.");
  });

  it("uses the singular for a one-second wait", async () => {
    const el = await render({ message: "Slow down.", retryAfterSeconds: 1 });
    expect(el.textContent).toContain("Try again in 1 second.");
  });

  it("shows no wait without Retry-After", async () => {
    const el = await render({ message: "Failed." });
    expect(el.textContent).toContain("Failed.");
    expect(el.textContent).not.toContain("Try again");
  });

  it("renders nothing without a message", async () => {
    const el = await render({ retryAfterSeconds: 5 });
    expect(el.querySelector("[role=alert]")).toBeNull();
  });

  it("puts projected content inside the alert, after the text", async () => {
    const fixture = TestBed.createComponent(ProjectionHost);
    await fixture.whenStable();
    const alert = host(fixture).querySelector("[role=alert]");
    expect(alert?.textContent).toContain("Missing scope.");
    expect(alert?.querySelector(".extra")).not.toBeNull();
  });
});

describe("ErrorMessageComponent actions", () => {
  it("shows no action button by default", async () => {
    const el = await render({ message: "Failed." });
    expect(el.querySelector("button")).toBeNull();
  });

  it.each([
    ["retry", "Try again"],
    ["reload", "Reload"],
  ])(
    "action %s adds a quiet button and emits on click",
    async (action, text) => {
      const fixture = TestBed.createComponent(ErrorMessageComponent);
      fixture.componentRef.setInput("message", "Failed.");
      fixture.componentRef.setInput("action", action);
      const emitted: string[] = [];
      fixture.componentInstance.actioned.subscribe((a) => emitted.push(a));
      await fixture.whenStable();
      const button = host(fixture).querySelector("button");
      expect(button?.textContent.trim()).toBe(text);
      expect(button?.classList.contains("dsw-button-quiet")).toBe(true);
      expect(button?.closest("[role=alert]")).toBeNull();
      button?.click();
      expect(emitted).toEqual([action]);
    },
  );

  it("stroked makes the action a secondary button", async () => {
    const el = await render({
      message: "Failed.",
      action: "retry",
      stroked: true,
    });
    const button = el.querySelector("button");
    expect(button?.classList.contains("dsw-button-secondary")).toBe(true);
    expect(button?.classList.contains("dsw-button-quiet")).toBe(false);
  });

  it("busy keeps the message and makes the action wait", async () => {
    const el = await render({ message: "x", action: "retry", busy: true });
    expect(el.querySelector(".error")).not.toBeNull();
    expect(el.querySelector(".action")?.getAttribute("aria-busy")).toBe("true");
  });

  it("no message means no action button either", async () => {
    const el = await render({ action: "retry" });
    expect(el.querySelector("button")).toBeNull();
  });
});

describe("ErrorMessageComponent layout and actions slot", () => {
  async function renderLayout(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(LayoutHost);
    await fixture.whenStable();
    return host(fixture);
  }

  it("defaults to stacked and puts dswErrorActions beside the action in one wrapping row when inline", async () => {
    const el = await renderLayout();
    const stacked = el.querySelector(".stacked .message");
    const inline = el.querySelector(".inline .message");
    expect(stacked?.classList.contains("inline")).toBe(false);
    expect(inline?.classList.contains("inline")).toBe(true);
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\[_ngcontent-[^\]]+\]/g, "")
      .replace(/\s+/g, "");
    expect(css).toContain(
      ".message{display:flex;flex-direction:column;gap:var(--dsw-space-line);}",
    );
    expect(css).toContain(
      ".message.inline{flex-flow:rowwrap;align-items:center;column-gap:var(--dsw-space-label);}",
    );
    expect(css).toContain(
      ".actions{display:flex;flex-wrap:wrap;align-items:center;gap:var(--dsw-space-label);}",
    );
  });

  it("projects dswErrorActions buttons beside the action, outside the alert, in both layouts", async () => {
    const el = await renderLayout();
    for (const selector of [".stacked", ".inline"]) {
      const root = el.querySelector(selector);
      const alert = root?.querySelector("[role=alert]");
      const actions = root?.querySelector(".actions");
      expect(alert?.querySelector(".extra")).toBeNull();
      expect(actions?.querySelectorAll("button")).toHaveLength(2);
      expect(actions?.querySelector("button.action")?.textContent?.trim()).toBe(
        "Try again",
      );
      expect(actions?.querySelector(".extra")?.textContent?.trim()).toBe(
        "Dismiss",
      );
    }
  });
});

describe("ErrorMessageComponent without a message", () => {
  it("takes no room until there is one, and announces that one", async () => {
    const fixture = TestBed.createComponent(ErrorMessageComponent);
    await fixture.whenStable();
    const el = host(fixture);
    expect(getComputedStyle(el).display).toBe("none");
    fixture.componentRef.setInput("message", "Failed.");
    await fixture.whenStable();
    expect(getComputedStyle(el).display).toBe("block");
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      "Failed.",
    );
  });
});
