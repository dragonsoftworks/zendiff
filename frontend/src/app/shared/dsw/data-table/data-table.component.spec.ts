// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import { CdkMenuItem } from "@angular/cdk/menu";
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DSW_MENU } from "../menu/menu.component";
import { DSW_DATA_TABLE, type DswTableSort } from "./data-table.component";
import { element, found } from "../../util/dom.testing";

interface Person {
  readonly id: string;
  readonly name: string;
}

@Component({
  imports: [DSW_DATA_TABLE, DSW_MENU, CdkMenuItem],
  template: `
    <dsw-data-table
      label="People"
      i18n-label="@@dsw.data-table.spec.label"
      [rows]="rows()"
      [wide]="wide()"
      [rowLabel]="rowLabel()"
      [error]="error()"
      (retry)="retries.set(retries() + 1)"
      [pages]="pages()"
      [loading]="loading()"
      [selectable]="selectable()"
      [density]="density()"
      emptyTitle="Nobody here"
      i18n-emptyTitle="@@dsw.data-table.spec.empty"
      [(sort)]="sort"
      [(page)]="page"
      [(selected)]="selected"
    >
      <ng-template dswColumn="name" header="Name" sortable let-row>
        <span class="name" i18n="@@dsw.data-table.spec.name">{{
          row.name
        }}</span>
      </ng-template>
      <ng-template dswColumn="id" header="Id" align="end" let-row
        ><span i18n="@@dsw.data-table.spec.id">{{ row.id }}</span></ng-template
      >
      <ng-template dswRowActions let-row>
        <dsw-menu size="sm">
          <button
            cdkMenuItem
            dswMenuItem
            class="edit"
            i18n="@@dsw.data-table.spec.edit"
            (cdkMenuItemTriggered)="edited.set(row.id)"
          >
            Edit
          </button>
        </dsw-menu>
      </ng-template>
      <ng-container i18n="@@dsw.data-table.spec.none"
        >No people yet.</ng-container
      >
      <button
        dswEmptyStateAction
        type="button"
        class="add"
        i18n="@@dsw.data-table.spec.add"
      >
        Add
      </button>
    </dsw-data-table>
  `,
})
class HostComponent {
  readonly rows = signal<readonly Person[]>([
    { id: "a", name: "Ada" },
    { id: "b", name: "Bo" },
  ]);
  readonly pages = signal(3);
  readonly loading = signal(false);
  readonly selectable = signal(true);
  readonly density = signal<"dense" | "row" | "two-line">("row");
  readonly wide = signal(false);
  readonly sort = signal<DswTableSort | null>(null);
  readonly page = signal(1);
  readonly selected = signal<readonly string[]>([]);
  readonly edited = signal("");
  readonly rowLabel = signal<((row: Person) => string) | undefined>(undefined);
  readonly error = signal<string | undefined>(undefined);
  readonly retries = signal(0);
}

@Component({
  imports: [DSW_DATA_TABLE],
  template: `
    <dsw-data-table
      label="People"
      i18n-label="@@dsw.data-table.spec.label"
      [rows]="[{ id: 'a' }]"
      [selectable]="selectable()"
    >
      <ng-template dswColumn="id" header="Id" let-row
        ><span i18n="@@dsw.data-table.spec.id">{{ row.id }}</span></ng-template
      >
    </dsw-data-table>
  `,
})
class TextHostComponent {
  readonly selectable = signal(false);
}

function checkbox(host: HTMLElement): HTMLInputElement {
  const input = host.querySelector("input");
  if (!input) throw new Error("no checkbox");
  return input;
}

async function render() {
  const fixture = TestBed.createComponent(HostComponent);
  await fixture.whenStable();
  const el = element(fixture.nativeElement);
  const all = (selector: string): HTMLElement[] =>
    Array.from(el.querySelectorAll<HTMLElement>(selector));
  const one = (selector: string): HTMLElement => {
    return found(el, selector, HTMLElement);
  };
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  return { host: fixture.componentInstance, el, all, one, settle };
}

describe("DataTableComponent layout", () => {
  it("draws a header and a row per item from the column templates", async () => {
    const { all } = await render();
    expect(all("th").map((th) => th.textContent?.trim())).toEqual([
      "",
      "Name",
      "Id",
      "",
    ]);
    expect(all("tr.row").length).toBe(2);
    expect(all(".name").map((n) => n.textContent)).toEqual(["Ada", "Bo"]);
    expect(all("td.end .value")[0]?.textContent?.trim()).toBe("a");
  });
});

describe("DataTableComponent wrapping and wide tables", () => {
  it("wraps its cells to fit by default and scrolls sideways only with wide", async () => {
    const { host, one, settle } = await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    const scroll = /\.scroll\[[^\]]+\]\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(scroll).toContain("overflow:hiddenauto");
    const cell = /\.cell\[[^\]]+\]\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(cell).toContain("overflow-wrap:break-word");
    const value = /\.value\[[^\]]+\]\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(value).toContain("max-inline-size:var(--dsw-table-word)");
    expect(value).toContain("min-inline-size:100%");
    const table = one("dsw-data-table");
    expect(table.classList).not.toContain("is-wide");
    host.wide.set(true);
    await settle();
    expect(table.classList).toContain("is-wide");
  });
});

describe("DataTableComponent stacked rows", () => {
  it("keeps explicit table roles, and labels every cell but the title once", async () => {
    const { all, one } = await render();
    expect(one("table").getAttribute("role")).toBe("table");
    expect(all("tr").map((tr) => tr.getAttribute("role"))).toEqual([
      "row",
      "row",
      "row",
    ]);
    expect(all("th").every((th) => th.role === "columnheader")).toBe(true);
    expect(all("td").every((td) => td.role === "cell")).toBe(true);
    expect(all("td.title .value").map((v) => v.textContent?.trim())).toEqual([
      "Ada",
      "Bo",
    ]);
    const labels = all(".column-label");
    expect(labels.map((l) => l.textContent?.trim())).toEqual(["Id", "Id"]);
    expect(labels.every((l) => l.getAttribute("aria-hidden") === "true")).toBe(
      true,
    );
  });

  it("stacks rows in a narrow container unless wide, keeping select-all and the sort buttons", async () => {
    const { all } = await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    expect(css).toContain("container-type:inline-size");
    expect(css).toContain("@container(max-width:30rem){");
    expect(css).toMatch(/:not\(\.is-wide\)[^{]*\.row\[[^\]]+\]\{display:grid/);
    expect(all("th.plain").length).toBe(2);
    expect(all("tr.header-row")[0]?.classList).toContain("dsw-sticky");
  });
});

describe("DataTableComponent sort, select and page", () => {
  it("cycles one sorted column: ascending, descending, none, with aria-sort", async () => {
    const { host, one, settle } = await render();
    const header = (): HTMLElement => one("th:nth-child(2)");
    expect(header().getAttribute("aria-sort")).toBe("none");
    expect(one("th:nth-child(3)").hasAttribute("aria-sort")).toBe(false);
    one("th:nth-child(2) button").click();
    await settle();
    expect(host.sort()).toEqual({ column: "name", direction: "asc" });
    expect(header().getAttribute("aria-sort")).toBe("ascending");
    one("th:nth-child(2) button").click();
    await settle();
    expect(host.sort()).toEqual({ column: "name", direction: "desc" });
    expect(header().getAttribute("aria-sort")).toBe("descending");
    one("th:nth-child(2) button").click();
    await settle();
    expect(host.sort()).toBeNull();
    expect(header().getAttribute("aria-sort")).toBe("none");
  });

  it("does not reorder the rows itself", async () => {
    const { host, all, one, settle } = await render();
    host.sort.set({ column: "name", direction: "desc" });
    await settle();
    expect(all(".name").map((n) => n.textContent)).toEqual(["Ada", "Bo"]);
    expect(one("th:nth-child(2)").getAttribute("aria-sort")).toBe("descending");
  });

  it("selects rows by id and all on the page, with a mixed header", async () => {
    const { host, one, all, settle } = await render();
    const box = (selector: string): HTMLInputElement => checkbox(one(selector));
    host.selected.set(["elsewhere"]);
    await settle();
    all(".select-row input")[0]?.click();
    await settle();
    expect(host.selected()).toEqual(["elsewhere", "a"]);
    expect(box(".select-all").indeterminate).toBe(true);
    box(".select-all").click();
    await settle();
    expect(host.selected()).toEqual(["elsewhere", "a", "b"]);
    box(".select-all").click();
    await settle();
    expect(host.selected()).toEqual(["elsewhere"]);
    expect(all("tr.row.selected").length).toBe(0);
  });
});

describe("DataTableComponent selection marks and paging", () => {
  it("marks selected rows and leaves the checkbox column out when not selectable", async () => {
    const { host, all, settle } = await render();
    host.selected.set(["b"]);
    await settle();
    expect(all("tr.row.selected").length).toBe(1);
    host.selectable.set(false);
    await settle();
    expect(all(".select-row").length).toBe(0);
  });

  it("asks for another page through the pager and hides it for one page", async () => {
    const { host, one, all, settle } = await render();
    one("button.next").click();
    await settle();
    expect(host.page()).toBe(2);
    host.pages.set(1);
    await settle();
    expect(all("dsw-pager nav").length).toBe(0);
  });
});

describe("DataTableComponent actions and states", () => {
  it("sets row height from the density and sticks the header", async () => {
    const { host, one, settle, all } = await render();
    expect(one("table").style.getPropertyValue("--_table-row")).toBe(
      "var(--dsw-row)",
    );
    host.density.set("dense");
    await settle();
    expect(one("table").style.getPropertyValue("--_table-row")).toBe(
      "var(--dsw-row-dense)",
    );
    host.density.set("two-line");
    await settle();
    expect(one("table").style.getPropertyValue("--_table-row")).toBe(
      "var(--dsw-row-two-line)",
    );
    expect(
      all("th").every((th) => th.classList.contains("cdk-table-sticky")),
    ).toBe(true);
  });

  it("grows a row on touch only for what is pressed in it: a checkbox or a menu", async () => {
    const fixture = TestBed.createComponent(TextHostComponent);
    await fixture.whenStable();
    const table = found(
      element(fixture.nativeElement),
      "dsw-data-table",
      HTMLElement,
    );
    expect(table.classList.contains("is-text")).toBe(true);
    fixture.componentInstance.selectable.set(true);
    await fixture.whenStable();
    expect(table.classList.contains("is-text")).toBe(false);
    const { one } = await render();
    expect(one("dsw-data-table").classList.contains("is-text")).toBe(false);
  });

  it("opens the row's actions menu with that row", async () => {
    const { host, all, one, settle } = await render();
    all("button.more")[1]?.click();
    await settle();
    const item = document.querySelector<HTMLElement>("button.edit");
    expect(item).not.toBeNull();
    item?.click();
    await settle();
    expect(host.edited()).toBe("b");
    expect(one("button.more").getAttribute("aria-label")).toBe("Row actions");
  });

  it("shows a skeleton while loading without rows, and keeps rows while loading with them", async () => {
    const { host, el, one, settle } = await render();
    host.loading.set(true);
    await settle();
    expect(el.querySelectorAll("tr.row").length).toBe(2);
    expect(one(".scroll").getAttribute("aria-busy")).toBe("true");
    expect(el.querySelector("dsw-row-skeleton")).toBeNull();
    host.rows.set([]);
    await settle();
    expect(el.querySelector("dsw-row-skeleton")).not.toBeNull();
    expect(el.querySelector("dsw-empty-state")).toBeNull();
  });

  it("shows the empty state with the title and the content when there are no rows", async () => {
    const { host, el, settle } = await render();
    host.rows.set([]);
    await settle();
    const empty = el.querySelector("dsw-empty-state");
    expect(empty?.textContent).toContain("Nobody here");
    expect(empty?.textContent).toContain("No people yet.");
    expect(el.querySelector("dsw-row-skeleton")).toBeNull();
    expect(
      el.querySelector<HTMLInputElement>(".select-all input")?.disabled,
    ).toBe(true);
  });
});

describe("DataTableComponent names", () => {
  it("names the table, and each row's checkbox and menu by its row", async () => {
    const { host, one, all, settle } = await render();
    expect(one("table").getAttribute("aria-label")).toBe("People");
    const names = (): (string | null | undefined)[] => [
      all(".select-row input")[1]?.getAttribute("aria-label"),
      all("button.more")[1]?.getAttribute("aria-label"),
    ];
    expect(names()).toEqual(["Select row", "Row actions"]);
    host.rowLabel.set((row) => row.name);
    await settle();
    expect(names()).toEqual(["Select Bo", "Actions for Bo"]);
  });

  it.each([
    ["an empty", ""],
    ["a repeated", "a"],
  ])("throws on %s row id in dev mode", (_, id) => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.rows.set([
      { id: "a", name: "Ada" },
      { id, name: "Bo" },
    ]);
    expect(() => fixture.detectChanges()).toThrow(/row id/);
  });
});

describe("DataTableComponent error, refresh and empty action", () => {
  it("shows an error in place of the skeleton and the empty state, with a retry that is busy while it loads", async () => {
    const { host, el, one, settle } = await render();
    host.rows.set([]);
    host.error.set("Could not load people.");
    await settle();
    expect(one('[role="alert"]').textContent).toContain(
      "Could not load people.",
    );
    expect(el.querySelector("dsw-empty-state")).toBeNull();
    one("dsw-error-message button").click();
    expect(host.retries()).toBe(1);
    host.loading.set(true);
    await settle();
    expect(el.querySelector("dsw-row-skeleton")).toBeNull();
    expect(one("dsw-error-message button").getAttribute("aria-busy")).toBe(
      "true",
    );
  });

  it("keeps the rows when a refresh fails", async () => {
    const { host, el, all, settle } = await render();
    host.error.set("Could not load people.");
    await settle();
    expect(all("tr.row").length).toBe(2);
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("shows a slow refresh as a bar over the rows, never on a first load", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const fixture = TestBed.createComponent(HostComponent);
      const el = element(fixture.nativeElement);
      const wait = (): void => {
        fixture.detectChanges();
        TestBed.tick();
        vi.advanceTimersByTime(300);
        fixture.detectChanges();
      };
      fixture.componentInstance.loading.set(true);
      wait();
      expect(el.querySelector("mat-progress-bar")).not.toBeNull();
      fixture.componentInstance.rows.set([]);
      wait();
      expect(el.querySelector("mat-progress-bar")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("puts a marked button of its content in the empty state's action row", async () => {
    const { host, one, settle } = await render();
    host.rows.set([]);
    await settle();
    expect(one("dsw-empty-state .action .add").textContent).toContain("Add");
    expect(one("dsw-empty-state .text").textContent).not.toContain("Add");
  });
});
