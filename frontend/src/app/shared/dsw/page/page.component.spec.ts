// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { PageComponent, PageCrumbsDirective } from "./page.component";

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
  const el: unknown = fixture.nativeElement;
  if (!(el instanceof HTMLElement)) throw new Error("no element");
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
    expect(rows(el)).toEqual(["crumbs", "title", "subtitle", "content"]);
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
    expect(rows(el)).toEqual(["title", "content"]);
  });

  it("keeps every frame row while loading and draws skeletons in them", async () => {
    const el = await render((h) => h.loading.set(true));
    expect(rows(el)).toEqual(["crumbs", "title", "subtitle", "content"]);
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
