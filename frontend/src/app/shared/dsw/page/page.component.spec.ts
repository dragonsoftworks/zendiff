// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
  PageActionsDirective,
  PageComponent,
  PageCrumbsDirective,
} from "./page.component";
import { element, found } from "../../util/dom.testing";

@Component({
  imports: [PageComponent, PageCrumbsDirective],
  template: `<dsw-page
    [heading]="heading"
    [subheading]="subtitle()"
    [loading]="loading()"
    [lines]="3"
  >
    @if (withCrumbs()) {
      <nav class="trail" dswPageCrumbs></nav>
    }
    <p class="body"></p>
  </dsw-page>`,
})
class Host {
  readonly heading = "Chapter one";
  readonly loading = signal(false);
  readonly withCrumbs = signal(true);
  readonly subtitle = signal<string | undefined>("By someone");
}

async function render(
  set: (host: Host) => void = () => undefined,
): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(Host);
  set(fixture.componentInstance);
  await fixture.whenStable();
  const el = element(fixture.nativeElement);
  return el;
}

function rows(el: HTMLElement): string[] {
  return [...(el.querySelector(".column")?.children ?? [])].map(
    (c) =>
      [...c.classList].filter(
        (n) => !n.startsWith("dsw-") && !n.startsWith("ng-"),
      )[0] ?? "",
  );
}

describe("PageComponent", () => {
  it("frames crumbs, title, subtitle and the projected content in one column", async () => {
    const el = await render();
    expect(rows(el)).toEqual(["crumbs", "head", "subtitle", "content"]);
    expect(el.querySelector(".crumbs .trail")).not.toBeNull();
    expect(el.querySelector("h1.title")?.textContent).toBe("Chapter one");
    expect(el.querySelector(".subtitle")?.textContent).toBe("By someone");
    expect(el.querySelector(".content .body")).not.toBeNull();
    expect(el.querySelector("dsw-document-skeleton")).toBeNull();
  });

  it("drops the crumbs and subtitle rows when they are not given", async () => {
    const el = await render((h) => {
      h.withCrumbs.set(false);
      h.subtitle.set(undefined);
    });
    expect(rows(el)).toEqual(["head", "content"]);
  });

  it("keeps every frame row while loading and draws skeletons in them", async () => {
    const el = await render((h) => h.loading.set(true));
    expect(rows(el)).toEqual(["crumbs", "head", "subtitle", "content"]);
    expect(
      el.querySelector(".crumbs .crumb-bar[aria-hidden=true]"),
    ).not.toBeNull();
    expect(
      el.querySelector(".title .title-block[aria-hidden=true]"),
    ).not.toBeNull();
    expect(el.querySelector(".subtitle .subtitle-bar")).not.toBeNull();
    expect(
      el
        .querySelector("dsw-document-skeleton.content")
        ?.querySelectorAll(".line").length,
    ).toBe(3);
    expect(el.querySelector(".trail, .body, h1")).toBeNull();
  });
});

@Component({
  imports: [PageComponent, PageActionsDirective],
  template: `<dsw-page
    [heading]="book()?.title ?? ''"
    [subheading]="book()?.author ?? '…'"
    [loading]="!book()"
    [width]="width()"
  >
    <div dswPageActions class="tools"><button type="button">+</button></div>
    <p class="body"></p>
  </dsw-page>`,
})
class ActionsHost {
  readonly book = signal<{ title: string; author: string } | undefined>({
    title: "Emma",
    author: "Jane Austen",
  });
  readonly width = signal<"text" | "wide">("text");
}

describe("PageComponent actions and width", () => {
  it("puts the actions in the title's row and keeps their room, unusable, while loading", async () => {
    const fixture = TestBed.createComponent(ActionsHost);
    await fixture.whenStable();
    const el = element(fixture.nativeElement);
    const tools = found(el, ".tools", HTMLElement);
    const row = found(el, "h1", HTMLElement).parentElement;
    expect(row?.contains(tools)).toBe(true);
    expect(tools.closest("[inert]")).toBeNull();
    expect(el.querySelector(".content .tools")).toBeNull();
    fixture.componentInstance.book.set(undefined);
    await fixture.whenStable();
    expect(el.querySelector(".tools")).toBe(tools);
    expect(tools.closest("[inert]")).not.toBeNull();
    expect(el.querySelector(".subtitle-bar")).not.toBeNull();
  });

  it("drops the cap of the text column when wide", async () => {
    const fixture = TestBed.createComponent(ActionsHost);
    await fixture.whenStable();
    const column = found(
      element(fixture.nativeElement),
      ".column",
      HTMLElement,
    );
    expect(column.classList).not.toContain("is-wide");
    fixture.componentInstance.width.set("wide");
    await fixture.whenStable();
    expect(column.classList).toContain("is-wide");
    expect(getComputedStyle(column).maxInlineSize).toBe("none");
  });
});
