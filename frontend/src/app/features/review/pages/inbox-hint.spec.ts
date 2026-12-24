import { found, host } from "../../../shared/util/dom.testing";
import { By } from "@angular/platform-browser";
import { DswInsertPanelComponent } from "../../../shared/dsw/insert-panel/insert-panel.component";
import { setup, stubScrollTo } from "./inbox.page.testing";

let restoreScrollTo: () => void;
beforeEach(() => {
  restoreScrollTo = stubScrollTo();
});
afterEach(() => {
  restoreScrollTo();
});

function chips(): HTMLButtonElement[] {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>(".cdk-overlay-pane button"),
  );
}

async function ready() {
  const ctx = await setup();
  document.body.appendChild(ctx.fixture.nativeElement);
  const input = found(host(ctx.fixture), "input", HTMLInputElement);
  const panel: unknown = ctx.fixture.debugElement.query(
    By.directive(DswInsertPanelComponent),
  ).componentInstance;
  if (!(panel instanceof DswInsertPanelComponent))
    throw new Error("no hint panel");
  const flush = async () => {
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
  };
  return { ...ctx, input, panel, flush };
}

describe("InboxPage filter hints", () => {
  it("opens on focus while empty and closes on typing", async () => {
    const { fixture, input, flush } = await ready();
    input.focus();
    await flush();
    expect(chips().map((c) => c.textContent?.trim())).toEqual([
      "repo:",
      "author:",
      '"…"',
    ]);
    expect(input.getAttribute("aria-controls")).toContain("dsw-insert-panel");
    input.value = "x";
    input.dispatchEvent(new Event("input"));
    await flush();
    expect(chips().length).toBe(0);
    expect(input.getAttribute("aria-controls")).toBeNull();
    fixture.nativeElement.remove();
  });

  it("stays closed when the filter has text", async () => {
    const { fixture, facade, input, flush } = await ready();
    facade.setText("login");
    await flush();
    input.focus();
    await flush();
    expect(chips().length).toBe(0);
    fixture.nativeElement.remove();
  });

  it("closes on blur and on Escape", async () => {
    const { fixture, input, flush } = await ready();
    input.focus();
    await flush();
    input.blur();
    await flush();
    expect(chips().length).toBe(0);
    input.focus();
    await flush();
    expect(chips().length).toBe(3);
    const escape = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(escape);
    await flush();
    expect(escape.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);
    expect(chips().length).toBe(0);
    fixture.nativeElement.remove();
  });
});

describe("InboxPage filter hint chips", () => {
  it("closes on an outside click", async () => {
    const { fixture, input, flush } = await ready();
    input.focus();
    await flush();
    document.body.dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true }),
    );
    await flush();
    expect(chips().length).toBe(0);
    fixture.nativeElement.remove();
  });

  it("inserts a chip into the field, keeps focus and closes", async () => {
    const { fixture, facade, input, flush } = await ready();
    input.focus();
    await flush();
    chips()[0]?.click();
    await flush();
    expect(facade.text()).toBe("repo:");
    expect(document.activeElement).toBe(input);
    expect(chips().length).toBe(0);
    fixture.nativeElement.remove();
  });

  it("closes with Escape inside the panel and returns to the field", async () => {
    const { fixture, input, flush } = await ready();
    input.focus();
    await flush();
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
    );
    chips()[0]?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await flush();
    expect(document.activeElement).toBe(input);
    expect(chips().length).toBe(0);
    fixture.nativeElement.remove();
  });

  it("leaves Arrow Down in the field to the inbox list", async () => {
    const { fixture, input, flush } = await ready();
    input.focus();
    await flush();
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowDown",
        bubbles: true,
        cancelable: true,
      }),
    );
    await flush();
    expect(document.activeElement?.getAttribute("role")).toBe("listbox");
    expect(chips().length).toBe(0);
    fixture.nativeElement.remove();
  });

  it("moves into the chips with Tab and back with a chip", async () => {
    const { fixture, facade, input, flush } = await ready();
    input.focus();
    await flush();
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
    );
    expect(document.activeElement).toBe(chips()[0]);
    chips()[0]?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    expect(document.activeElement).toBe(chips()[1]);
    chips()[1]?.click();
    await flush();
    expect(facade.text()).toBe("author:");
    expect(document.activeElement).toBe(input);
    fixture.nativeElement.remove();
  });
});
