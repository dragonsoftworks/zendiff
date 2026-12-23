// Copied from dsw-guidelines presets/angular @ v1.0.0-851-gc7c22e1; do not edit, rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DSW_LIST, DswListSize } from "./list.component";

@Component({
  imports: [DSW_LIST],
  template: `
    <dsw-list
      class="list"
      [selectable]="selectable()"
      [size]="size()"
      [(value)]="value"
    >
      <button dswListItem value="inbox" type="button" class="inbox">
        <svg dswListLeading class="leading-icon" aria-hidden="true"></svg>
        <span dswListTitle i18n="@@dsw.list.spec.title"
          >Add idempotency keys</span
        >
        <span dswListMeta i18n="@@dsw.list.spec.meta">#333 · harbor-api</span>
        <span dswListTrailing i18n="@@dsw.list.spec.trailing">0m</span>
      </button>
      <button dswListItem value="files" type="button" class="files">
        <span dswListTitle i18n="@@dsw.list.spec.files">Files</span>
        <span dswListMeta i18n="@@dsw.list.spec.dir">src/main</span>
        <span dswListTrailing i18n="@@dsw.list.spec.count">3</span>
      </button>
      <button
        dswListItem
        value="overview"
        type="button"
        class="overview"
        [selected]="overviewSelected()"
        [active]="overviewActive()"
        i18n="@@dsw.list.spec.overview"
      >
        Overview
      </button>
    </dsw-list>
  `,
})
class Host {
  readonly selectable = signal(false);
  readonly size = signal<`${DswListSize}`>(DswListSize.Md);
  readonly value = signal<string | undefined>(undefined);
  readonly overviewSelected = signal(false);
  readonly overviewActive = signal(false);
}

async function render(set?: (host: Host) => void): Promise<{
  el: HTMLElement;
  host: Host;
  stable: () => Promise<void>;
}> {
  const fixture = TestBed.createComponent(Host);
  const host = fixture.componentInstance;
  set?.(host);
  await fixture.whenStable();
  fixture.detectChanges();
  TestBed.tick();
  await fixture.whenStable();
  const el: unknown = fixture.nativeElement;
  if (!(el instanceof HTMLElement)) throw new Error("no element");
  return {
    el,
    host,
    stable: async () => {
      await fixture.whenStable();
      fixture.detectChanges();
      TestBed.tick();
      await fixture.whenStable();
    },
  };
}

function row(el: HTMLElement, cls: string): HTMLElement {
  const found = el.querySelector<HTMLElement>(`.${cls}`);
  if (!found) throw new Error(`no .${cls}`);
  return found;
}

function key(target: HTMLElement, k: string): void {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }),
  );
}

describe("DswListComponent plain list structure", () => {
  it("is a plain list of listitems without listbox attributes or roving tabindex", async () => {
    const { el } = await render();
    const list = el.querySelector("dsw-list");
    expect(list?.getAttribute("role")).toBe("list");
    expect(list?.hasAttribute("tabindex")).toBe(false);
    expect(list?.hasAttribute("aria-disabled")).toBe(false);
    expect(list?.hasAttribute("aria-readonly")).toBe(false);
    expect(list?.hasAttribute("aria-orientation")).toBe(false);
    expect(list?.hasAttribute("aria-multiselectable")).toBe(false);
    expect(list?.classList.contains("dsw-list-selectable")).toBe(false);
    for (const cls of ["inbox", "files", "overview"]) {
      const item = row(el, cls);
      expect(item.getAttribute("role")).toBe("listitem");
      expect(item.getAttribute("tabindex")).toBeNull();
      expect(item.hasAttribute("aria-selected")).toBe(false);
      expect(item.hasAttribute("data-active")).toBe(false);
      expect(item.hasAttribute("aria-disabled")).toBe(false);
      expect(item.classList.contains("dsw-list-item")).toBe(true);
    }
  });

  it("projects leading, title, meta and trailing slots and unmarked content as the title", async () => {
    const { el } = await render();
    const inbox = row(el, "inbox");
    expect(inbox.querySelector(".leading .leading-icon")).not.toBeNull();
    expect(inbox.querySelector(".title")?.textContent).toContain(
      "Add idempotency keys",
    );
    expect(inbox.querySelector(".meta")?.textContent).toContain("#333");
    expect(inbox.querySelector(".trailing")?.textContent).toContain("0m");
    expect(row(el, "overview").querySelector(".title")?.textContent).toContain(
      "Overview",
    );
  });

  it("shows selected and active state from inputs on plain rows", async () => {
    const { el, host, stable } = await render();
    const overview = row(el, "overview");
    expect(overview.classList.contains("dsw-list-item-selected")).toBe(false);
    expect(overview.classList.contains("dsw-list-item-active")).toBe(false);
    host.overviewSelected.set(true);
    host.overviewActive.set(true);
    await stable();
    expect(overview.classList.contains("dsw-list-item-selected")).toBe(true);
    expect(overview.classList.contains("dsw-list-item-active")).toBe(true);
    expect(overview.hasAttribute("aria-selected")).toBe(false);
  });
});

describe("DswListComponent density and inert keys", () => {
  it.each([DswListSize.Sm, DswListSize.Md, DswListSize.Lg])(
    "sets the %s density on the container and rows",
    async (size) => {
      const { el, host, stable } = await render();
      host.size.set(size);
      await stable();
      expect(
        el.querySelector("dsw-list")?.classList.contains(`dsw-list-${size}`),
      ).toBe(true);
      for (const cls of ["inbox", "files", "overview"]) {
        expect(row(el, cls).classList.contains(`dsw-list-item-${size}`)).toBe(
          true,
        );
      }
    },
  );

  it("ignores keyboard navigation in a plain list", async () => {
    const { el } = await render();
    const inbox = row(el, "inbox");
    inbox.focus();
    key(inbox, "ArrowDown");
    expect(document.activeElement).toBe(inbox);
  });
});

describe("DswListComponent selectable structure", () => {
  it("is a listbox of options with roving tabindex and the selected aria state", async () => {
    const { el } = await render((host) => {
      host.selectable.set(true);
      host.value.set("files");
    });
    const list = el.querySelector("dsw-list");
    expect(list?.getAttribute("role")).toBe("listbox");
    expect(list?.getAttribute("aria-orientation")).toBe("vertical");
    expect(list?.getAttribute("aria-multiselectable")).toBe("false");
    expect(list?.classList.contains("dsw-list-selectable")).toBe(true);
    const inbox = row(el, "inbox");
    const files = row(el, "files");
    const overview = row(el, "overview");
    expect(inbox.getAttribute("role")).toBe("option");
    expect(files.getAttribute("aria-selected")).toBe("true");
    expect(inbox.getAttribute("aria-selected")).toBe("false");
    expect(files.classList.contains("dsw-list-item-selected")).toBe(true);
    expect(inbox.classList.contains("dsw-list-item-selected")).toBe(false);
    expect(files.getAttribute("tabindex")).toBe("0");
    expect(inbox.getAttribute("tabindex")).toBe("-1");
    expect(overview.getAttribute("tabindex")).toBe("-1");
    expect(
      ["inbox", "files", "overview"].map((c) => row(el, c).id),
    ).not.toContain("");
  });

  it("returns to a plain list when selectable turns off", async () => {
    const { el, host, stable } = await render((host) => {
      host.selectable.set(true);
      host.value.set("files");
    });
    host.selectable.set(false);
    await stable();
    const list = el.querySelector("dsw-list");
    expect(list?.getAttribute("role")).toBe("list");
    expect(list?.hasAttribute("tabindex")).toBe(false);
    const files = row(el, "files");
    expect(files.getAttribute("role")).toBe("listitem");
    expect(files.hasAttribute("aria-selected")).toBe(false);
    expect(files.hasAttribute("tabindex")).toBe(false);
    expect(files.hasAttribute("data-active")).toBe(false);
    expect(files.classList.contains("dsw-list-item-selected")).toBe(false);
  });
});

describe("DswListComponent selectable keyboard and click", () => {
  it("moves focus and selection on arrow keys and updates value", async () => {
    const { el, host, stable } = await render((host) => {
      host.selectable.set(true);
      host.value.set("inbox");
    });
    const inbox = row(el, "inbox");
    const files = row(el, "files");
    inbox.focus();
    key(inbox, "ArrowDown");
    await stable();
    expect(document.activeElement).toBe(files);
    expect(files.getAttribute("aria-selected")).toBe("true");
    expect(files.classList.contains("dsw-list-item-selected")).toBe(true);
    expect(inbox.getAttribute("aria-selected")).toBe("false");
    expect(host.value()).toBe("files");
    key(files, "ArrowUp");
    await stable();
    expect(document.activeElement).toBe(inbox);
    expect(host.value()).toBe("inbox");
    key(inbox, "End");
    await stable();
    expect(host.value()).toBe("overview");
    key(inbox, "Home");
    await stable();
    expect(host.value()).toBe("inbox");
  });

  it("selects a row on click and follows external value changes", async () => {
    const { el, host, stable } = await render((host) => {
      host.selectable.set(true);
      host.value.set("inbox");
    });
    const files = row(el, "files");
    files.click();
    await stable();
    expect(host.value()).toBe("files");
    expect(files.getAttribute("aria-selected")).toBe("true");
    expect(files.classList.contains("dsw-list-item-active")).toBe(true);
    host.value.set("overview");
    await stable();
    expect(row(el, "overview").getAttribute("aria-selected")).toBe("true");
    expect(
      row(el, "overview").classList.contains("dsw-list-item-selected"),
    ).toBe(true);
    expect(files.getAttribute("aria-selected")).toBe("false");
  });
});
