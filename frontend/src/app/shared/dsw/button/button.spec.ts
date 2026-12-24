// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, ErrorHandler, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ButtonDirective, ButtonSplitDirective } from "./button";
import { found, host } from "../../util/dom.testing";

interface Case {
  readonly id: string;
  readonly kind: "" | "primary" | "secondary" | "quiet" | "danger";
  readonly tone: "" | "success" | "warning" | "danger" | "neutral" | "accent";
  readonly size: "" | "xs" | "sm" | "md" | "lg";
  readonly icon: boolean;
}

const CASES: readonly Case[] = [
  { id: "plain", kind: "", tone: "", size: "", icon: false },
  { id: "secondary", kind: "secondary", tone: "", size: "", icon: false },
  {
    id: "quiet",
    kind: "quiet",
    tone: "",
    size: "",
    icon: false,
  },
  {
    id: "quiet-accent",
    kind: "quiet",
    tone: "accent",
    size: "",
    icon: false,
  },
  { id: "danger", kind: "danger", tone: "", size: "", icon: false },
  { id: "success", kind: "secondary", tone: "success", size: "", icon: false },
  { id: "warning", kind: "secondary", tone: "warning", size: "", icon: false },
  {
    id: "tone-danger",
    kind: "secondary",
    tone: "danger",
    size: "",
    icon: false,
  },
  { id: "neutral", kind: "secondary", tone: "neutral", size: "", icon: false },
  {
    id: "primary-tone",
    kind: "primary",
    tone: "success",
    size: "",
    icon: false,
  },
  { id: "xs", kind: "", tone: "", size: "xs", icon: false },
  { id: "sm", kind: "", tone: "", size: "sm", icon: false },
  { id: "md", kind: "", tone: "", size: "md", icon: false },
  { id: "lg", kind: "", tone: "", size: "lg", icon: false },
  { id: "icon", kind: "quiet", tone: "", size: "", icon: true },
];

@Component({
  imports: [ButtonDirective, ButtonSplitDirective],
  template: `
    <span dswButtonSplit class="split">
      <button dswButton="secondary" type="button">{{ label }}</button>
      <button
        dswButton="secondary"
        tone="accent"
        icon
        [attr.aria-label]="label"
        type="button"
      ></button>
    </span>
    @for (c of cases; track c.id) {
      <button
        [dswButton]="c.kind"
        [tone]="c.tone"
        [size]="c.size"
        [icon]="c.icon"
        [attr.aria-label]="c.icon ? label : null"
        [class]="c.id"
        type="button"
      >
        {{ label }}
      </button>
    }
    <div [attr.data-dsw-size]="contextSize">
      <button dswButton class="ctx" type="button">{{ label }}</button>
    </div>
    <a [dswButton]="kind" href="/x" class="anchor">{{ label }}</a>
    <button
      dswButton
      class="state"
      type="button"
      [disabled]="disabled()"
      [busy]="busy()"
      (click)="clicks.set(clicks() + 1)"
    >
      {{ label }}
    </button>
  `,
})
class Host {
  readonly label = "x";
  readonly cases = CASES;
  readonly contextSize = "md";
  readonly kind = "quiet";
  readonly disabled = signal(false);
  readonly busy = signal(false);
  readonly clicks = signal(0);
}

@Component({
  imports: [ButtonDirective],
  template: `
    <button dswButton class="p-unset" type="button">{{ label }}</button>
    <button dswButton class="p-off" type="button" [pressed]="false">
      {{ label }}
    </button>
    <button dswButton class="p-on" type="button" [pressed]="true">
      {{ label }}
    </button>
    <button dswButton class="blk" type="button" block>{{ label }}</button>
    <button dswButton="quiet" class="f-start" type="button" flush="start">
      {{ label }}
    </button>
    <button dswButton="quiet" class="f-end" type="button" flush="end">
      {{ label }}
    </button>
  `,
})
class PressedHost {
  readonly label = "x";
}

@Component({
  imports: [ButtonDirective],
  template: `<button dswButton icon type="button">{{ label }}</button>`,
})
class UnlabelledIcon {
  readonly label = "x";
}

async function render(): Promise<{
  fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  el: HTMLElement;
}> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = host(fixture);
  return { fixture, el };
}

function pick(el: HTMLElement, selector: string): HTMLElement {
  return found(el, selector, HTMLElement);
}

describe("ButtonDirective", () => {
  it("is primary by default and takes the kit class", async () => {
    const { el } = await render();
    const b = pick(el, ".plain");
    expect(b.classList.contains("dsw-button")).toBe(true);
    expect(b.classList.contains("dsw-button-primary")).toBe(true);
    expect(
      b.classList.contains("dsw-button-xs") ||
        b.classList.contains("dsw-button-md"),
    ).toBe(false);
  });

  it.each([
    ["secondary", "dsw-button-secondary"],
    ["quiet", "dsw-button-quiet"],
    ["danger", "dsw-button-danger"],
  ])("takes kind %s from the attribute value", async (selector, cls) => {
    const { el } = await render();
    const b = pick(el, `.${selector}`);
    expect(b.classList.contains(cls)).toBe(true);
    expect(b.classList.contains("dsw-button-primary")).toBe(false);
  });

  it.each([
    ["success", "dsw-button-success"],
    ["warning", "dsw-button-warning"],
    ["tone-danger", "dsw-button-tone-danger"],
    ["neutral", "dsw-button-neutral"],
  ])("a secondary button takes tone %s", async (selector, cls) => {
    const { el } = await render();
    expect(pick(el, `.${selector}`).classList.contains(cls)).toBe(true);
  });

  it("gives a quiet button its tone", async () => {
    const { el } = await render();
    expect(
      pick(el, ".quiet-accent").classList.contains("dsw-button-accent"),
    ).toBe(true);
  });

  it("ignores a tone on a primary button", async () => {
    const { el } = await render();
    expect(
      pick(el, ".primary-tone").classList.contains("dsw-button-success"),
    ).toBe(false);
  });

  it.each(["xs", "sm", "md", "lg"])("takes size %s", async (size) => {
    const { el } = await render();
    const b = pick(el, `.${size}`);
    expect(b.classList.contains(`dsw-button-${size}`)).toBe(true);
    expect(b.getAttribute("data-dsw-size")).toBe(size);
    for (const other of ["xs", "sm", "md", "lg"].filter((s) => s !== size)) {
      expect(b.classList.contains(`dsw-button-${other}`)).toBe(false);
    }
  });

  it("follows the container's size when it has none of its own", async () => {
    const { el } = await render();
    const b = pick(el, ".ctx");
    expect(b.closest("[data-dsw-size]")?.getAttribute("data-dsw-size")).toBe(
      "md",
    );
    expect(b.className).not.toMatch(/dsw-button-(xs|sm|md|lg)/);
  });
});

describe("ButtonDirective pressed and block", () => {
  async function renderPressed(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(PressedHost);
    await fixture.whenStable();
    const el = host(fixture);
    return el;
  }

  it("has no aria-pressed unless pressed is bound", async () => {
    const el = await renderPressed();
    const b = pick(el, ".p-unset");
    expect(b.hasAttribute("aria-pressed")).toBe(false);
    expect(b.classList.contains("dsw-button-pressed")).toBe(false);
  });

  it("sets aria-pressed and the selected class from pressed", async () => {
    const el = await renderPressed();
    const off = pick(el, ".p-off");
    expect(off.getAttribute("aria-pressed")).toBe("false");
    expect(off.classList.contains("dsw-button-pressed")).toBe(false);
    const on = pick(el, ".p-on");
    expect(on.getAttribute("aria-pressed")).toBe("true");
    expect(on.classList.contains("dsw-button-pressed")).toBe(true);
  });

  it("block adds the full-width class only when set", async () => {
    const el = await renderPressed();
    expect(pick(el, ".blk").classList.contains("dsw-button-block")).toBe(true);
    expect(pick(el, ".p-unset").classList.contains("dsw-button-block")).toBe(
      false,
    );
  });
});

describe("ButtonDirective flush", () => {
  it.each(["start", "end"])("marks the %s edge only when set", async (side) => {
    const fixture = TestBed.createComponent(PressedHost);
    await fixture.whenStable();
    const el = host(fixture);
    const cls = `dsw-button-flush-${side}`;
    expect(pick(el, `.f-${side}`).classList.contains(cls)).toBe(true);
    expect(pick(el, ".p-unset").classList.contains(cls)).toBe(false);
  });
});

describe("ButtonSplitDirective", () => {
  it("is a group of a decision button and a toggle", async () => {
    const { el } = await render();
    const split = pick(el, ".split");
    expect(split.classList.contains("dsw-button-split")).toBe(true);
    expect(split.getAttribute("role")).toBe("group");
    expect(split.querySelectorAll("button.dsw-button")).toHaveLength(2);
    expect(
      split.lastElementChild?.classList.contains("dsw-button-accent"),
    ).toBe(true);
  });
});

describe("ButtonDirective icon and anchor", () => {
  it("is square with an aria-label as an icon button", async () => {
    const { el } = await render();
    const b = pick(el, ".icon");
    expect(b.classList.contains("dsw-button-icon")).toBe(true);
    expect(b.getAttribute("aria-label")).toBe("x");
  });

  it("reports an icon button without an aria-label in dev mode", async () => {
    const handleError = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useValue: { handleError } }],
    });
    const fixture = TestBed.createComponent(UnlabelledIcon);
    await fixture.whenStable();
    expect(handleError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("aria-label"),
      }),
    );
  });

  it("works on an anchor", async () => {
    const { el } = await render();
    const a = pick(el, "a.anchor");
    expect(a.classList.contains("dsw-button-quiet")).toBe(true);
  });
});

describe("ButtonDirective states", () => {
  it("disabled sets aria-disabled, stays focusable and ignores clicks", async () => {
    const { fixture, el } = await render();
    const b = pick(el, ".state");
    expect(b.hasAttribute("aria-disabled")).toBe(false);
    b.click();
    expect(fixture.componentInstance.clicks()).toBe(1);
    fixture.componentInstance.disabled.set(true);
    await fixture.whenStable();
    expect(b.getAttribute("aria-disabled")).toBe("true");
    expect(b.hasAttribute("disabled")).toBe(false);
    b.focus();
    expect(document.activeElement).toBe(b);
    b.click();
    expect(fixture.componentInstance.clicks()).toBe(1);
  });

  it("busy sets aria-busy, ignores clicks and clears with it", async () => {
    const { fixture, el } = await render();
    const b = pick(el, ".state");
    fixture.componentInstance.busy.set(true);
    await fixture.whenStable();
    expect(b.getAttribute("aria-busy")).toBe("true");
    expect(b.classList.contains("dsw-button-busy")).toBe(true);
    b.click();
    expect(fixture.componentInstance.clicks()).toBe(0);
    fixture.componentInstance.busy.set(false);
    await fixture.whenStable();
    expect(b.hasAttribute("aria-busy")).toBe(false);
    expect(b.style.minInlineSize).toBe("");
  });

  it("marks keyboard focus through the CDK focus monitor", async () => {
    const { fixture, el } = await render();
    const b = pick(el, ".plain");
    b.focus();
    await fixture.whenStable();
    expect(b.classList.contains("cdk-focused")).toBe(true);
    b.blur();
    await fixture.whenStable();
    expect(b.classList.contains("cdk-focused")).toBe(false);
  });
});
