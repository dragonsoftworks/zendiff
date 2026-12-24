// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DSW_LIST, DswListSize } from "./list.component";
import { element, found } from "../../util/dom.testing";

const KEY_CODES: Record<string, number> = {
  ArrowUp: 38,
  ArrowDown: 40,
  Home: 36,
  End: 35,
};

@Component({
  imports: [DSW_LIST],
  template: `
    <dsw-list
      class="list"
      aria-label="Files"
      i18n-aria-label="@@dsw.list.spec.name"
      [size]="size()"
    >
      <button dswListItem type="button" class="inbox">
        <svg dswListLeading class="leading-icon" aria-hidden="true"></svg>
        <span dswListTitle i18n="@@dsw.list.spec.title"
          >Add idempotency keys</span
        >
        <span dswListMeta i18n="@@dsw.list.spec.meta">#333 · harbor-api</span>
        <span dswListTrailing i18n="@@dsw.list.spec.trailing">0m</span>
      </button>
      <button dswListItem type="button" class="files">
        <span dswListTitle i18n="@@dsw.list.spec.files">Files</span>
        <span dswListMeta i18n="@@dsw.list.spec.dir">src/main</span>
        <span dswListTrailing i18n="@@dsw.list.spec.count">3</span>
      </button>
      <button
        dswListItem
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
  readonly size = signal<`${DswListSize}`>(DswListSize.Md);
  readonly overviewSelected = signal(false);
  readonly overviewActive = signal(false);
}

@Component({
  imports: [DSW_LIST],
  template: `
    <dsw-list class="controls">
      <button dswListItem type="button" class="as-button">
        {{ label }}
      </button>
      <a dswListItem href="#b" class="as-link">{{ label }}</a>
      <div dswListItem class="between">{{ label }}</div>
    </dsw-list>
    <dsw-list class="static">
      <div dswListItem class="as-static">{{ label }}</div>
    </dsw-list>
  `,
})
class RowKinds {
  readonly label = "x";
}

@Component({
  imports: [DSW_LIST],
  template: `
    <dsw-list>
      <button
        dswListItem
        type="button"
        class="disabled-button"
        [disabled]="disabled()"
        (click)="buttonClicks.set(buttonClicks() + 1)"
      >
        {{ label }}
      </button>
      <a
        dswListItem
        href="#x"
        class="disabled-link"
        [disabled]="disabled()"
        (click)="linkClicks.set(linkClicks() + 1); $event.preventDefault()"
      >
        {{ label }}
      </a>
    </dsw-list>
  `,
})
class DisabledRows {
  readonly label = "x";
  readonly disabled = signal(true);
  readonly buttonClicks = signal(0);
  readonly linkClicks = signal(0);
}

async function render(): Promise<{
  el: HTMLElement;
  host: Host;
  stable: () => Promise<void>;
}> {
  const fixture = TestBed.createComponent(Host);
  const host = fixture.componentInstance;
  await fixture.whenStable();
  fixture.detectChanges();
  TestBed.tick();
  await fixture.whenStable();
  const el = element(fixture.nativeElement);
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
  return found(el, `.${cls}`, HTMLElement);
}

function key(target: HTMLElement, k: string): void {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }),
  );
}

describe("DswListComponent plain list events", () => {
  it.each(["click", "keydown", "focusin"])(
    "lets a row's %s reach what is round the list",
    async (type) => {
      const { el } = await render();
      const heard = vi.fn();
      el.addEventListener(type, heard);
      const event =
        type === "keydown"
          ? new KeyboardEvent(type, {
              key: "Escape",
              bubbles: true,
              cancelable: true,
            })
          : new Event(type, { bubbles: true, cancelable: true });
      row(el, "inbox").dispatchEvent(event);
      expect(heard).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(false);
    },
  );
});

describe("DswListComponent plain list structure", () => {
  it("is a plain group of buttons without listbox attributes or roving tabindex", async () => {
    const { el } = await render();
    const list = el.querySelector("dsw-list");
    expect(list?.getAttribute("role")).toBe("group");
    expect(list?.getAttribute("aria-label")).toBe("Files");
    expect(list?.hasAttribute("tabindex")).toBe(false);
    expect(list?.hasAttribute("aria-disabled")).toBe(false);
    expect(list?.hasAttribute("aria-readonly")).toBe(false);
    expect(list?.hasAttribute("aria-orientation")).toBe(false);
    expect(list?.hasAttribute("aria-multiselectable")).toBe(false);
    for (const cls of ["inbox", "files", "overview"]) {
      const item = row(el, cls);
      expect(item.hasAttribute("role")).toBe(false);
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

describe("DswListComponent row kinds", () => {
  async function renderKinds(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(RowKinds);
    await fixture.whenStable();
    return element(fixture.nativeElement);
  }

  it("leaves a button and a link their own role, in a group", async () => {
    const el = await renderKinds();
    expect(row(el, "as-button").hasAttribute("role")).toBe(false);
    expect(row(el, "as-link").hasAttribute("role")).toBe(false);
    expect(el.querySelector('.controls[role="group"]')).not.toBeNull();
    expect(row(el, "between").hasAttribute("role")).toBe(false);
  });

  it("makes static rows the items of a list", async () => {
    const el = await renderKinds();
    expect(el.querySelector('.static[role="list"]')).not.toBeNull();
    expect(row(el, "as-static").getAttribute("role")).toBe("listitem");
  });

  it("gives only controls the pointer and the hover shade", async () => {
    const el = await renderKinds();
    el.style.setProperty("--dsw-row-hover", "red");
    const look = (cls: string): [string, string] => {
      const style = getComputedStyle(row(el, cls));
      return [style.cursor, style.getPropertyValue("--_row-hover")];
    };
    expect(look("as-button")).toEqual(["pointer", "red"]);
    expect(look("as-link")).toEqual(["pointer", "red"]);
    expect(look("as-static")).toEqual(["default", ""]);
    expect(look("between")).toEqual(["default", ""]);
  });
});

@Component({
  imports: [DSW_LIST],
  template: `
    <dsw-list class="controls" size="lg">
      <div dswListRow class="with-action">
        <button
          dswListItem
          type="button"
          class="open"
          [selected]="selected()"
          [disabled]="disabled()"
          (click)="opened.set(opened() + 1)"
        >
          {{ label }}
        </button>
        <button
          type="button"
          dswListAction
          class="remove"
          (click)="removed.set(removed() + 1)"
        >
          {{ label }}
        </button>
      </div>
    </dsw-list>
    <dsw-list class="static">
      <div dswListRow class="static-row">
        <div dswListItem class="static-item">{{ label }}</div>
        <button type="button" dswListAction>{{ label }}</button>
      </div>
    </dsw-list>
  `,
})
class ActionRows {
  readonly label = "x";
  readonly selected = signal(false);
  readonly disabled = signal(false);
  readonly opened = signal(0);
  readonly removed = signal(0);
}

describe("DswListComponent row with an action", () => {
  async function renderRows(): Promise<{
    el: HTMLElement;
    host: ActionRows;
    stable: () => Promise<void>;
  }> {
    const fixture = TestBed.createComponent(ActionRows);
    await fixture.whenStable();
    return {
      el: element(fixture.nativeElement),
      host: fixture.componentInstance,
      stable: async () => {
        await fixture.whenStable();
      },
    };
  }

  it("puts the action beside the row's control, sized xs, each with its own click", async () => {
    const { el, host } = await renderRows();
    const open = row(el, "open");
    const remove = row(el, "remove");
    expect(open.contains(remove)).toBe(false);
    expect(
      remove.closest("[data-dsw-size]")?.getAttribute("data-dsw-size"),
    ).toBe("xs");
    remove.click();
    expect([host.opened(), host.removed()]).toEqual([0, 1]);
    open.click();
    expect([host.opened(), host.removed()]).toEqual([1, 1]);
  });

  it("keeps the roles: a group of controls, a list of static rows", async () => {
    const { el } = await renderRows();
    expect(row(el, "controls").getAttribute("role")).toBe("group");
    expect(row(el, "with-action").hasAttribute("role")).toBe(false);
    expect(row(el, "open").hasAttribute("role")).toBe(false);
    expect(row(el, "static").getAttribute("role")).toBe("list");
    expect(row(el, "static-row").getAttribute("role")).toBe("listitem");
    expect(row(el, "static-item").hasAttribute("role")).toBe(false);
  });

  it("draws the state of the row's control on the whole row", async () => {
    const { el, host, stable } = await renderRows();
    const wrapper = row(el, "with-action");
    expect(wrapper.classList).toContain("dsw-list-row-lg");
    expect(wrapper.classList).toContain("dsw-list-row-control");
    expect(row(el, "static-row").classList).not.toContain(
      "dsw-list-row-control",
    );
    expect(wrapper.classList).not.toContain("dsw-list-row-selected");
    host.selected.set(true);
    await stable();
    expect(wrapper.classList).toContain("dsw-list-row-selected");
    host.disabled.set(true);
    await stable();
    expect(wrapper.classList).not.toContain("dsw-list-row-control");
  });
});

@Component({
  imports: [DSW_LIST],
  template: `
    <dsw-list [arrowKeys]="arrows()">
      <div dswListRow>
        <button dswListItem type="button" class="one">{{ label }}</button>
        <button type="button" dswListAction class="one-action">
          {{ label }}
        </button>
      </div>
      <button dswListItem type="button" class="two" [disabled]="true">
        {{ label }}
      </button>
      <div dswListItem class="note">{{ label }}</div>
      <div dswListRow>
        <a dswListItem href="#c" class="three" [selected]="selected()">{{
          label
        }}</a>
        <button type="button" dswListAction class="three-action">
          {{ label }}
        </button>
      </div>
    </dsw-list>
  `,
})
class ArrowRows {
  readonly label = "x";
  readonly arrows = signal(true);
  readonly selected = signal(false);
}

describe("DswListComponent arrow keys", () => {
  async function renderArrows(set?: (host: ArrowRows) => void) {
    const fixture = TestBed.createComponent(ArrowRows);
    set?.(fixture.componentInstance);
    await fixture.whenStable();
    const el = element(fixture.nativeElement);
    const tabindex = () =>
      ["one", "one-action", "two", "note", "three", "three-action"].map(
        (name) => row(el, name).getAttribute("tabindex"),
      );
    const press = async (key: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      });
      // CDK's key manager reads keyCode, which jsdom does not fill.
      Object.defineProperty(event, "keyCode", { get: () => KEY_CODES[key] });
      document.activeElement?.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };
    const focus = async (name: string) => {
      row(el, name).focus();
      await fixture.whenStable();
    };
    document.body.append(el);
    return { el, fixture, tabindex, press, focus };
  }

  afterEach(() => {
    document.body.replaceChildren();
  });

  it("leaves every row a tab stop unless asked", async () => {
    const { tabindex } = await renderArrows((host) => {
      host.arrows.set(false);
    });
    expect(tabindex()).toEqual([null, null, null, null, null, null]);
  });

  it("has one tab stop, the selected row or else the first, with its actions", async () => {
    const first = await renderArrows();
    expect(first.tabindex()).toEqual(["0", "0", "-1", null, "-1", "-1"]);
    document.body.replaceChildren();
    const chosen = await renderArrows((host) => {
      host.selected.set(true);
    });
    expect(chosen.tabindex()).toEqual(["-1", "-1", "-1", null, "0", "0"]);
  });

  it("moves between the rows that act with Up, Down, Home and End, disabled ones too", async () => {
    const { el, tabindex, press, focus } = await renderArrows();
    await focus("one");
    for (const [key, name] of [
      ["ArrowDown", "two"],
      ["ArrowDown", "three"],
      ["ArrowDown", "three"],
      ["ArrowUp", "two"],
      ["Home", "one"],
      ["ArrowUp", "one"],
      ["End", "three"],
    ] as const) {
      expect((await press(key)).defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(row(el, name));
    }
    expect(tabindex()).toEqual(["-1", "-1", "-1", null, "0", "0"]);
  });

  it("moves from a row's action to the next row, and follows focus", async () => {
    const { el, tabindex, press, focus } = await renderArrows();
    await focus("three-action");
    expect(tabindex()).toEqual(["-1", "-1", "-1", null, "0", "0"]);
    await press("ArrowUp");
    expect(document.activeElement).toBe(row(el, "two"));
  });

  it("leaves modified keys alone", async () => {
    const { el, press, focus } = await renderArrows();
    await focus("one");
    const event = await press("ArrowDown", { altKey: true });
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(row(el, "one"));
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

describe("DswListComponent disabled rows", () => {
  it("marks a disabled button or link aria-disabled and ignores activation", async () => {
    const fixture = TestBed.createComponent(DisabledRows);
    await fixture.whenStable();
    const el = element(fixture.nativeElement);
    const button = found(el, ".disabled-button", HTMLElement);
    const link = found(el, ".disabled-link", HTMLElement);
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(link.getAttribute("aria-disabled")).toBe("true");
    const buttonClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    });
    button.dispatchEvent(buttonClick);
    expect(buttonClick.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.buttonClicks()).toBe(0);
    const linkClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    });
    link.dispatchEvent(linkClick);
    expect(linkClick.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.linkClicks()).toBe(0);
    fixture.componentInstance.disabled.set(false);
    await fixture.whenStable();
    expect(button.hasAttribute("aria-disabled")).toBe(false);
    button.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
    expect(fixture.componentInstance.buttonClicks()).toBe(1);
    link.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
    expect(fixture.componentInstance.linkClicks()).toBe(1);
  });
});
