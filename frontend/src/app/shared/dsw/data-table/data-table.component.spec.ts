// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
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
      [rows]="rows()"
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
  readonly sort = signal<DswTableSort | null>(null);
  readonly page = signal(1);
  readonly selected = signal<readonly string[]>([]);
  readonly edited = signal("");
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
    expect(all("td.end")[0]?.textContent?.trim()).toBe("a");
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
