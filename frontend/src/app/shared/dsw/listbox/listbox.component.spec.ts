// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { DswListSize } from "../list/list.component";
import { found, host } from "../../util/dom.testing";
import { DSW_LISTBOX } from "./listbox.component";

@Component({
  imports: [DSW_LISTBOX],
  template: `
    <dsw-listbox
      aria-label="Files"
      i18n-aria-label="@@dsw.listbox.spec.name"
      [size]="size()"
      [(value)]="value"
    >
      <div dswOption value="inbox" class="inbox">
        <svg dswListLeading class="leading-icon" aria-hidden="true"></svg>
        <span dswListTitle>{{ text }}</span>
        <span dswListMeta>{{ text }}</span>
        <span dswListTrailing>{{ text }}</span>
      </div>
      <div dswOption value="files" class="files">{{ text }}</div>
      <div dswOption value="locked" class="locked" disabled>{{ text }}</div>
      <div
        dswOption
        value="overview"
        class="overview"
        label="overview"
        i18n-label="@@dsw.listbox.spec.overview"
      >
        {{ text }}
      </div>
    </dsw-listbox>
  `,
})
class Host {
  readonly text = "x";
  readonly size = signal<`${DswListSize}`>(DswListSize.Md);
  readonly value = signal<string | undefined>("inbox");
}

const ROWS = ["inbox", "files", "locked", "overview"] as const;

async function render(value = "inbox"): Promise<ComponentFixture<Host>> {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.value.set(value);
  await fixture.whenStable();
  return fixture;
}

function row(fixture: ComponentFixture<Host>, cls: string): HTMLElement {
  return found(host(fixture), `.${cls}`, HTMLElement);
}

/** The rows that say they are selected, and those that look it. */
function selected(fixture: ComponentFixture<Host>): {
  said: string[];
  drawn: string[];
} {
  return {
    said: ROWS.filter(
      (cls) => row(fixture, cls).getAttribute("aria-selected") === "true",
    ),
    drawn: ROWS.filter((cls) =>
      row(fixture, cls).classList.contains("dsw-list-item-selected"),
    ),
  };
}

async function press(
  fixture: ComponentFixture<Host>,
  key: string,
): Promise<void> {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
  await fixture.whenStable();
}

describe("DswListboxComponent structure", () => {
  it("is a named listbox of options with one tab stop", async () => {
    const fixture = await render("files");
    const list = found(host(fixture), "dsw-listbox", HTMLElement);
    expect(list.getAttribute("role")).toBe("listbox");
    expect(list.getAttribute("aria-label")).toBe("Files");
    expect(list.getAttribute("aria-multiselectable")).toBe("false");
    expect(ROWS.map((cls) => row(fixture, cls).getAttribute("role"))).toEqual(
      ROWS.map(() => "option"),
    );
    expect(
      ROWS.filter((cls) => row(fixture, cls).getAttribute("tabindex") === "0"),
    ).toEqual(["files"]);
    expect(row(fixture, "locked").getAttribute("aria-disabled")).toBe("true");
    expect(selected(fixture)).toEqual({ said: ["files"], drawn: ["files"] });
  });

  it("selects the first row while the value is unset", async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.value.set(undefined);
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe("inbox");
    expect(selected(fixture)).toEqual({ said: ["inbox"], drawn: ["inbox"] });
  });

  it("draws the row of dsw-list: its slots, and its height by size", async () => {
    const fixture = await render();
    const inbox = row(fixture, "inbox");
    expect(inbox.querySelector(".leading .leading-icon")).not.toBeNull();
    for (const slot of [".title", ".meta", ".trailing"]) {
      expect(inbox.querySelector(slot)?.textContent).toContain("x");
    }
    expect(
      row(fixture, "files").querySelector(".title")?.textContent,
    ).toContain("x");
    for (const size of [DswListSize.Sm, DswListSize.Md, DswListSize.Lg]) {
      fixture.componentInstance.size.set(size);
      await fixture.whenStable();
      expect(inbox.classList.contains(`dsw-list-item-${size}`)).toBe(true);
    }
  });
});

describe("DswListboxComponent selection", () => {
  it.each([
    [["ArrowDown"], "files"],
    [["ArrowDown", "ArrowUp"], "inbox"],
    [["End"], "overview"],
    [["End", "Home"], "inbox"],
    [["o"], "overview"],
  ])("moves focus and value with %s", async (keys, value) => {
    const fixture = await render();
    row(fixture, "inbox").focus();
    for (const key of keys) await press(fixture, key);
    expect(document.activeElement).toBe(row(fixture, value));
    expect(fixture.componentInstance.value()).toBe(value);
    expect(selected(fixture)).toEqual({ said: [value], drawn: [value] });
  });

  it("focuses a disabled row and leaves the value", async () => {
    const fixture = await render("files");
    row(fixture, "files").focus();
    await press(fixture, "ArrowDown");
    expect(document.activeElement).toBe(row(fixture, "locked"));
    expect(fixture.componentInstance.value()).toBe("files");
  });

  it("selects a row on click and follows the value set outside", async () => {
    const fixture = await render();
    row(fixture, "files").click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe("files");
    fixture.componentInstance.value.set("overview");
    await fixture.whenStable();
    expect(selected(fixture)).toEqual({
      said: ["overview"],
      drawn: ["overview"],
    });
  });
});
