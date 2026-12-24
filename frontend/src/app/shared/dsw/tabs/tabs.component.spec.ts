// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
  DSW_TABS,
  DswTabsActivation,
  DswTabsSize,
  type DswTab,
} from "./tabs.component";
import { element, found } from "../../util/dom.testing";

const TABS: readonly DswTab[] = [
  { value: "all", label: "All" },
  { value: "mine", label: "Created by me" },
  { value: "draft", label: "Draft", disabled: true },
  { value: "approval", label: "Requires my approval" },
];

@Component({
  imports: [DSW_TABS],
  template: `
    <dsw-tabs
      [tabs]="tabs()"
      [(selected)]="selected"
      [activation]="activation()"
      [size]="size()"
      [ariaLabel]="ariaLabel"
    >
      <ng-template dswTabPanel="all">
        <span class="panel-all">{{ label }}</span>
      </ng-template>
      <ng-template dswTabPanel="mine">
        <span class="panel-mine">{{ label }}</span>
      </ng-template>
      <ng-template dswTabPanel="draft">
        <span class="panel-draft">{{ label }}</span>
      </ng-template>
      <ng-template dswTabPanel="approval">
        <span class="panel-approval">{{ label }}</span>
      </ng-template>
    </dsw-tabs>
  `,
})
class Host {
  readonly label = "Content";
  readonly ariaLabel = "Inbox filter";
  readonly tabs = signal<readonly DswTab[]>(TABS);
  readonly selected = signal<string | undefined>(undefined);
  readonly activation = signal<`${DswTabsActivation}`>(
    DswTabsActivation.Automatic,
  );
  readonly size = signal<`${DswTabsSize}`>(DswTabsSize.Sm);
}

async function render() {
  const fixture = TestBed.createComponent(Host);
  const el = element(fixture.nativeElement);
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const tabList = (): HTMLElement => {
    const list = found(el, ".tab-list", HTMLElement);
    return list;
  };
  const tabs = (): HTMLElement[] => [
    ...el.querySelectorAll<HTMLElement>(".tab"),
  ];
  const tab = (label: string): HTMLElement => {
    const match = tabs().find((item) => item.textContent?.trim() === label);
    if (!match) throw new Error(`no tab ${label}`);
    return match;
  };
  const panels = (): HTMLElement[] => [
    ...el.querySelectorAll<HTMLElement>(".dsw-tab-panel"),
  ];
  const key = (target: HTMLElement, key: string): void => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
  };
  return {
    fixture,
    el,
    host: fixture.componentInstance,
    settle,
    tabList,
    tabs,
    tab,
    panels,
    key,
  };
}

describe("DswTabs structure and state", () => {
  it("renders a labelled tablist, tabs and panels with the first enabled tab selected", async () => {
    const { el, tabList, tabs, panels } = await render();
    expect(tabList().getAttribute("role")).toBe("tablist");
    expect(tabList().getAttribute("aria-label")).toBe("Inbox filter");
    expect(tabs().map((item) => item.textContent?.trim())).toEqual([
      "All",
      "Created by me",
      "Draft",
      "Requires my approval",
    ]);
    expect(tabs().map((item) => item.getAttribute("role"))).toEqual([
      "tab",
      "tab",
      "tab",
      "tab",
    ]);
    expect(tabs().map((item) => item.getAttribute("aria-selected"))).toEqual([
      "true",
      "false",
      "false",
      "false",
    ]);
    expect(tabs().map((item) => item.getAttribute("tabindex"))).toEqual([
      "0",
      "-1",
      "-1",
      "-1",
    ]);
    expect(tabs()[0]?.classList.contains("dsw-tab-selected")).toBe(true);
    expect(tabs()[1]?.classList.contains("dsw-tab-selected")).toBe(false);
    expect(panels().map((item) => item.getAttribute("role"))).toEqual([
      "tabpanel",
      "tabpanel",
      "tabpanel",
      "tabpanel",
    ]);
    expect(panels().map((item) => item.hasAttribute("inert"))).toEqual([
      false,
      true,
      true,
      true,
    ]);
    expect(el.querySelector(".panel-all")?.textContent).toBe("Content");
    expect(el.querySelector(".panel-mine")).toBeNull();
    expect(panels()[0]?.getAttribute("aria-labelledby")).toBe(tabs()[0]?.id);
    expect(tabs()[0]?.getAttribute("aria-controls")).toBe(panels()[0]?.id);
  });

  it("marks the disabled tab aria-disabled and ignores clicks on it", async () => {
    const { host, tab, settle } = await render();
    const draft = tab("Draft");
    expect(draft.getAttribute("aria-disabled")).toBe("true");
    draft.click();
    await settle();
    expect(host.selected()).toBe("all");
    expect(draft.getAttribute("aria-selected")).toBe("false");
    expect(tab("All").getAttribute("aria-selected")).toBe("true");
  });
});

describe("DswTabs selection and panels", () => {
  it("selects a tab on click, updates the model and swaps the visible panel", async () => {
    const { host, tab, settle, el, panels } = await render();
    tab("Created by me").click();
    await settle();
    expect(host.selected()).toBe("mine");
    expect(tab("Created by me").getAttribute("aria-selected")).toBe("true");
    expect(tab("Created by me").getAttribute("tabindex")).toBe("0");
    expect(tab("All").getAttribute("aria-selected")).toBe("false");
    expect(panels().map((item) => item.hasAttribute("inert"))).toEqual([
      true,
      false,
      true,
      true,
    ]);
    expect(el.querySelector(".panel-mine")?.textContent).toBe("Content");
    expect(el.querySelector(".panel-all")).toBeNull();
  });

  it("follows an external selected value and falls back to the first enabled tab", async () => {
    const { host, tab, settle, el } = await render();
    host.selected.set("approval");
    await settle();
    expect(tab("Requires my approval").getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(el.querySelector(".panel-approval")?.textContent).toBe("Content");
    host.selected.set("missing");
    await settle();
    expect(host.selected()).toBe("all");
    expect(tab("All").getAttribute("aria-selected")).toBe("true");
    expect(el.querySelector(".panel-all")?.textContent).toBe("Content");
  });

  it("falls back to the next enabled tab when the selected one becomes disabled", async () => {
    const { host, settle, tab } = await render();
    host.selected.set("mine");
    await settle();
    host.tabs.set(
      TABS.map((item) =>
        item.value === "mine" ? { ...item, disabled: true } : item,
      ),
    );
    await settle();
    expect(host.selected()).toBe("all");
    expect(tab("All").getAttribute("aria-selected")).toBe("true");
  });
});

describe("DswTabs automatic activation", () => {
  it("moves focus with arrows and selects on focus, skipping disabled tabs", async () => {
    const { tab, settle, key, host, el } = await render();
    const all = tab("All");
    all.focus();
    key(all, "ArrowRight");
    await settle();
    expect(document.activeElement).toBe(tab("Created by me"));
    expect(host.selected()).toBe("mine");
    expect(el.querySelector(".panel-mine")).not.toBeNull();
    key(tab("Created by me"), "ArrowRight");
    await settle();
    expect(document.activeElement).toBe(tab("Requires my approval"));
    expect(host.selected()).toBe("approval");
  });

  it("wraps with ArrowLeft and jumps with Home and End", async () => {
    const { tab, settle, key, host } = await render();
    tab("All").focus();
    key(tab("All"), "ArrowLeft");
    await settle();
    expect(document.activeElement).toBe(tab("Requires my approval"));
    expect(host.selected()).toBe("approval");
    key(tab("Requires my approval"), "Home");
    await settle();
    expect(document.activeElement).toBe(tab("All"));
    expect(host.selected()).toBe("all");
    key(tab("All"), "End");
    await settle();
    expect(document.activeElement).toBe(tab("Requires my approval"));
  });
});

describe("DswTabs manual activation", () => {
  it("moves focus without selecting and selects with Enter or Space", async () => {
    const { host, tab, settle, key, el } = await render();
    host.activation.set(DswTabsActivation.Manual);
    await settle();
    tab("All").focus();
    key(tab("All"), "ArrowRight");
    await settle();
    expect(document.activeElement).toBe(tab("Created by me"));
    expect(tab("All").getAttribute("aria-selected")).toBe("true");
    expect(el.querySelector(".panel-all")).not.toBeNull();
    key(tab("Created by me"), "Enter");
    await settle();
    expect(host.selected()).toBe("mine");
    expect(el.querySelector(".panel-mine")).not.toBeNull();
    key(tab("Created by me"), "ArrowRight");
    await settle();
    key(tab("Requires my approval"), " ");
    await settle();
    expect(host.selected()).toBe("approval");
    expect(el.querySelector(".panel-approval")).not.toBeNull();
  });

  it("clicking a tab activates it too", async () => {
    const { host, tab, settle } = await render();
    host.activation.set(DswTabsActivation.Manual);
    await settle();
    tab("Requires my approval").click();
    await settle();
    expect(host.selected()).toBe("approval");
    expect(tab("Requires my approval").getAttribute("aria-selected")).toBe(
      "true",
    );
  });
});

describe("DswTabs in a narrow place", () => {
  it("wraps its tabs onto another row and never scrolls sideways", async () => {
    await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    const list = /\.tab-list\[[^\]]+\]\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(list).toContain("flex-wrap:wrap");
    expect(list).not.toContain("overflow");
    expect(css).toMatch(/\.tab\[[^\]]+\]\{[^}]*flex:none/);
  });
});

describe("DswTabs sizes", () => {
  it("makes a tab a clickable box at the control's height that paints at the fill's", async () => {
    const { tab } = await render();
    expect(tab("All").querySelector(":scope > .segment")).not.toBeNull();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    expect(css).toMatch(
      /\.tab\[[^\]]+\]\{[^}]*block-size:var\(--dsw-control-size\)/,
    );
    expect(css).toMatch(
      /\.segment\[[^\]]+\]\{[^}]*block-size:calc\(var\(--dsw-control-fill\)/,
    );
  });

  it("maps xs, sm, md and lg to the control model classes and context size", async () => {
    const { host, settle, el } = await render();
    const tabsHost = found(el, "dsw-tabs", HTMLElement);
    expect(tabsHost.classList.contains("dsw-tabs-sm")).toBe(true);
    expect(tabsHost.dataset["dswSize"]).toBe("sm");
    for (const size of Object.values(DswTabsSize)) {
      host.size.set(size);
      await settle();
      expect(tabsHost.classList.contains(`dsw-tabs-${size}`)).toBe(true);
      expect(tabsHost.dataset["dswSize"]).toBe(size);
    }
  });
});
