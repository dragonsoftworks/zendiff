// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-251-g2c05d727; rerun bin/preset.
import { ScrollDispatcher } from "@angular/cdk/scrolling";
import { Location } from "@angular/common";
import { provideLocationMocks } from "@angular/common/testing";
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
  NavigationEnd,
  provideRouter,
  Router,
  RouterOutlet,
} from "@angular/router";
import { filter, firstValueFrom } from "rxjs";
import { Layout, WindowClass } from "../../../core/layout/window-class";
import { AppShellComponent, DSW_APP_SHELL } from "./app-shell.component";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [DSW_APP_SHELL],
  template: `<dsw-app-shell>
    <header dswShellHeader class="h">
      <button type="button" dswShellToggle="start">=</button>
    </header>
    <nav dswShellStart class="s">
      <a href="#x">=</a><button type="button">+</button>
    </nav>
    <p class="body"></p>
    <aside dswShellEnd class="e"></aside>
    <div dswShellDock class="d"></div>
  </dsw-app-shell>`,
})
class Host {}

const css = (): string =>
  [...document.head.querySelectorAll("style")]
    .map((style) => style.textContent ?? "")
    .join("")
    .replace(/\s+/g, "");

async function render(windowClass = WindowClass.Expanded) {
  const current = signal(windowClass);
  TestBed.configureTestingModule({
    providers: [{ provide: Layout, useValue: { windowClass: current } }],
  });
  const fixture = TestBed.createComponent(Host);
  const el = host(fixture);
  document.body.append(el);
  await fixture.whenStable();
  const find = (selector: string): HTMLElement =>
    found(el, selector, HTMLElement);
  const click = async (selector: string): Promise<void> => {
    find(selector).click();
    await fixture.whenStable();
  };
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
  };
  return { fixture, el, current, find, click, settle };
}

const TOGGLE = "[dswShellToggle]";

describe("AppShellComponent", () => {
  it("projects each slot into its region and the rest into main", async () => {
    const { el } = await render();
    expect(el.querySelector(".header .h")).not.toBeNull();
    expect(el.querySelector(".start .s")).not.toBeNull();
    expect(el.querySelector(".end .e")).not.toBeNull();
    expect(el.querySelector(".dock .d")).not.toBeNull();
    expect(el.querySelector("main .body")).not.toBeNull();
    expect(el.querySelector("main .h, main .s, main .e, main .d")).toBeNull();
  });

  it("makes main the one scroll region and a focus target", async () => {
    const { el } = await render();
    const mains = el.querySelectorAll("main");
    expect(mains.length).toBe(1);
    expect(mains[0]?.getAttribute("tabindex")).toBe("-1");
    expect(mains[0]?.id).toBe("main");
  });

  it("sizes the panels beside main and as drawers from the app knobs", async () => {
    await render();
    expect(css()).toContain("inline-size:var(--dsw-shell-panel-width)");
    expect(css()).toContain("inline-size:var(--dsw-shell-drawer-width)");
  });

  it("draws a panel line only where asked", async () => {
    const { find } = await render();
    expect(find(".start").classList).not.toContain("is-lined");
    TestBed.resetTestingModule();
    TestBed.overrideTemplate(Host, `<dsw-app-shell panelLines="start" />`);
    const lined = await render();
    expect(lined.find(".start").classList).toContain("is-lined");
    expect(lined.find(".end").classList).not.toContain("is-lined");
  });

  it("lets the CDK and the page scroll, focus and read main", async () => {
    const { fixture, find } = await render();
    const shell: unknown = fixture.debugElement.children[0]?.componentInstance;
    if (!(shell instanceof AppShellComponent)) throw new Error("no shell");
    const main = find("main");
    const scrollable = shell.scrollable();
    expect(scrollable?.getElementRef().nativeElement).toBe(main);
    expect(
      TestBed.inject(ScrollDispatcher).getAncestorScrollContainers(
        find(".body"),
      ),
    ).toContain(scrollable);

    // jsdom has no element scrolling.
    let top = 0;
    main.scrollTo = (options?: ScrollToOptions | number): void => {
      if (typeof options === "object") top = options.top ?? top;
    };
    Object.defineProperty(main, "scrollTop", {
      get: () => top,
      set: (value: number) => {
        top = value;
      },
    });
    shell.scrollTo({ top: 120 });
    expect(scrollable?.measureScrollOffset("top")).toBe(120);

    shell.focusMain();
    expect(document.activeElement).toBe(main);
  });

  it("gives no room to a slot the app leaves empty", async () => {
    await render();
    for (const slot of ["header", "start", "end", "dock"]) {
      expect(css()).toMatch(new RegExp(`\\.${slot}[^,{]*:empty[,{]`));
    }
  });

  it("exposes the keyboard inset as a custom property on the host", async () => {
    const { find } = await render();
    expect(find("dsw-app-shell").getAttribute("style")).toContain(
      "--_keyboard-inset",
    );
  });

  it("keeps the panels beside main in a wide window, with no toggle", async () => {
    const { find } = await render();
    expect(find(TOGGLE).style.display).toBe("none");
    expect(find(".start").classList).not.toContain("is-drawer");
  });

  it("makes only a panel with a toggle a drawer, so none is out of reach", async () => {
    const { find } = await render(WindowClass.Compact);
    expect(find(TOGGLE).style.display).toBe("");
    expect(find(".start").classList).toContain("is-drawer");
    expect(find(".end").classList).not.toContain("is-drawer");
  });

  it("opens the drawer with the focus in it and the rest inert", async () => {
    const { find, click } = await render(WindowClass.Compact);
    await click(TOGGLE);
    expect(find(".start").classList).toContain("is-open");
    expect(document.activeElement).toBe(find(".start"));
    expect(find("main").hasAttribute("inert")).toBe(true);
    expect(find(".dock").hasAttribute("inert")).toBe(true);
    expect(find(TOGGLE).getAttribute("aria-expanded")).toBe("true");
    expect(find(TOGGLE).getAttribute("aria-controls")).toBe(find(".start").id);
  });

  it("closes on Escape and beside the drawer, and gives the focus back", async () => {
    const { find, click, settle } = await render(WindowClass.Compact);
    await click(TOGGLE);
    find(".start").dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await settle();
    expect(find(".start").classList).not.toContain("is-open");
    expect(document.activeElement).toBe(find(TOGGLE));

    await click(TOGGLE);
    await click(".scrim");
    expect(find("main").hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(find(TOGGLE));
  });

  it("stays open for a button in it and closes when a link is followed", async () => {
    const { find, click } = await render(WindowClass.Compact);
    await click(TOGGLE);
    await click(".s button");
    expect(find(".start").classList).toContain("is-open");
    await click(".s a");
    expect(find(".start").classList).not.toContain("is-open");
    expect(document.activeElement).toBe(find("main"));
  });

  it("slides the drawer from its side and keeps it inert while closed", async () => {
    const { find, click } = await render(WindowClass.Compact);
    expect(css()).toContain("transform:translateX(var(--_away))");
    expect(find(".start").hasAttribute("inert")).toBe(true);
    expect(find(".scrim").classList).not.toContain("is-open");
    await click(TOGGLE);
    expect(find(".start").hasAttribute("inert")).toBe(false);
    expect(find(".scrim").classList).toContain("is-open");
  });

  it("forgets an open drawer when the window gets wide", async () => {
    const { find, click, current, settle } = await render(WindowClass.Medium);
    await click(TOGGLE);
    current.set(WindowClass.Expanded);
    await settle();
    expect(find("main").hasAttribute("inert")).toBe(false);
    current.set(WindowClass.Medium);
    await settle();
    expect(find(".start").classList).not.toContain("is-open");
  });
});

@Component({
  imports: [DSW_APP_SHELL, RouterOutlet],
  template: `<dsw-app-shell><router-outlet /></dsw-app-shell>`,
})
class RoutedHost {}

@Component({ template: `<p></p>` })
class Page {}

/** The shell with two routes. jsdom does not scroll, so main gets a scroll box `room` px deep. */
async function renderRouted() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: "a", component: Page },
        { path: "b", component: Page },
      ]),
      provideLocationMocks(),
    ],
  });
  const fixture = TestBed.createComponent(RoutedHost);
  const router = TestBed.inject(Router);
  router.initialNavigation();
  await fixture.whenStable();
  const main = found(host(fixture), "main", HTMLElement);
  const box = { room: 1000, top: 0 };
  Object.defineProperty(main, "scrollTop", {
    get: () => box.top,
    set: (value: number) => {
      box.top = Math.min(value, box.room);
    },
  });
  const go = async (url: string): Promise<void> => {
    await router.navigateByUrl(url);
    await fixture.whenStable();
  };
  const travel = async (by: 1 | -1): Promise<void> => {
    const arrived = firstValueFrom(
      router.events.pipe(filter((event) => event instanceof NavigationEnd)),
    );
    TestBed.inject(Location).historyGo(by);
    await arrived;
    await fixture.whenStable();
  };
  return { main, box, go, travel };
}

describe("AppShellComponent across routes", () => {
  it("starts main at the top on a new route and restores it on back and forward", async () => {
    const { box, go, travel } = await renderRouted();
    await go("/a");
    box.top = 300;
    await go("/b");
    expect(box.top).toBe(0);
    box.top = 120;
    await travel(-1);
    expect(box.top).toBe(300);
    await travel(1);
    expect(box.top).toBe(120);
  });

  it("stays where it is when only the query or the fragment changes", async () => {
    const { box, go } = await renderRouted();
    await go("/a");
    box.top = 300;
    await go("/a?sort=name");
    await go("/a?sort=name#notes");
    expect(box.top).toBe(300);
  });

  it("restores the position once content that loads later gives the room, unless the user scrolls first", async () => {
    const { main, box, go, travel } = await renderRouted();
    const grow = async (room: number): Promise<void> => {
      box.room = room;
      main.append(document.createElement("p"));
      await Promise.resolve();
    };
    await go("/a");
    box.top = 300;
    await go("/b");
    box.room = 50;
    await travel(-1);
    expect(box.top).toBe(50);
    await grow(200);
    await grow(1000);
    expect(box.top).toBe(300);

    await go("/b");
    box.room = 50;
    await travel(-1);
    main.dispatchEvent(new Event("wheel"));
    await grow(1000);
    expect(box.top).toBe(50);
  });
});

describe("AppShellComponent in print", () => {
  it("lets go of the window's height, so all of main prints, without the bars and panels", async () => {
    await render();
    const print = css().split("@mediaprint{")[1] ?? "";
    expect(print).toMatch(/\[_nghost[^{]*\{[^}]*block-size:auto/);
    expect(print).toMatch(/\.main[^{]*\{[^}]*overflow:visible/);
    expect(print).toMatch(/\.header[^{]*\{[^}]*display:none/);
  });
});
