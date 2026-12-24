// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-271-g2ab60fd8; rerun bin/preset.
import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { DSW_HOVER_CARD } from "./hover-card";
import {
  DSW_HOVER_CARD_CLOSE_DELAY as CLOSE,
  DSW_HOVER_CARD_OPEN_DELAY as OPEN,
} from "./hover-card.directive";
import { found } from "../../util/dom.testing";

@Component({
  imports: [DSW_HOVER_CARD],
  template: `
    @if (shown()) {
      <div
        class="host"
        [innerHTML]="html"
        [dswHoverCard]="preview"
        [dswHoverCardFor]="nameOf"
        (closed)="closes = closes + 1"
      ></div>
    }
    <ng-template #preview let-name
      ><span class="name">{{ name }}</span></ng-template
    >
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly shown = signal(true);
  readonly html =
    '<p><a href="#a" class="a"><em>A</em></a> <a href="#b" class="b">B</a> <a href="#n" class="none">N</a></p>';
  closes = 0;
  readonly nameOf = (link: HTMLAnchorElement): string | null =>
    link.className === "none" ? null : link.className;
}

async function render() {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const el = (selector: string): HTMLElement =>
    found(document, selector, HTMLElement);
  document.body.append(fixture.debugElement.nativeElement);
  const card = (): string | null =>
    document.querySelector("dsw-hover-card .name")?.textContent ?? null;
  const wait = (ms: number): void => {
    vi.advanceTimersByTime(ms);
    fixture.detectChanges();
  };
  const pointer = (
    type: string,
    from: Element,
    to: Element | null = null,
    pointerType = "mouse",
  ): void => {
    const event = new MouseEvent(type, {
      bubbles: type === "pointerover" || type === "pointerout",
      relatedTarget: to,
    });
    Object.defineProperty(event, "pointerType", { value: pointerType });
    from.dispatchEvent(event);
  };
  const hover = (selector: string): void => {
    pointer("pointerover", el(selector));
  };
  const unhover = (selector: string): void => {
    pointer("pointerout", el(selector), document.body);
  };
  const tabTo = (selector: string): void => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    el(selector).focus();
  };
  const escape = (target: Element): void => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  };
  const open = (selector: string): void => {
    hover(selector);
    wait(OPEN);
  };
  return {
    fixture,
    el,
    card,
    wait,
    pointer,
    hover,
    unhover,
    tabTo,
    escape,
    open,
  };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("DswHoverCard (link-previews-use-the-kit-hover-card)", () => {
  it("opens after a rest on a link in injected HTML, hidden from screen readers", async () => {
    const { el, card, wait, hover } = await render();
    hover(".a em");
    wait(OPEN - 1);
    expect(card()).toBeNull();
    wait(1);
    expect(card()).toBe("a");
    expect(el("dsw-hover-card").getAttribute("aria-hidden")).toBe("true");
    expect(el(".a").getAttributeNames()).toEqual(["href", "class"]);
  });

  it("opens nothing when the pointer leaves early or the link has no value", async () => {
    const { card, wait, hover, unhover } = await render();
    hover(".a");
    wait(OPEN - 1);
    unhover(".a");
    wait(OPEN);
    expect(card()).toBeNull();
    hover(".none");
    wait(OPEN);
    expect(card()).toBeNull();
  });

  it("stays while the pointer moves onto the card and closes after it leaves", async () => {
    const { fixture, el, card, wait, pointer, unhover, open } = await render();
    open(".a");
    unhover(".a");
    wait(CLOSE - 1);
    const pane = el(".cdk-overlay-pane");
    pointer("pointerenter", pane);
    wait(CLOSE * 2);
    expect(card()).toBe("a");
    pointer("pointerleave", pane);
    wait(CLOSE);
    expect(card()).toBeNull();
    expect(fixture.componentInstance.closes).toBe(1);
  });

  it("switches to the link the pointer moves to", async () => {
    const { card, wait, hover, unhover, open } = await render();
    open(".a");
    unhover(".a");
    hover(".b");
    wait(OPEN);
    expect(card()).toBe("b");
    expect(document.querySelectorAll("dsw-hover-card").length).toBe(1);
  });

  it("never opens for touch", async () => {
    const { el, card, wait, pointer } = await render();
    pointer("pointerover", el(".a"), null, "touch");
    document.dispatchEvent(new Event("touchstart"));
    el(".a").focus();
    wait(OPEN);
    expect(card()).toBeNull();
  });

  it("opens on keyboard focus and closes when focus leaves", async () => {
    const { el, card, wait, tabTo } = await render();
    tabTo(".a");
    document.dispatchEvent(new Event("scroll"));
    wait(OPEN);
    expect(card()).toBe("a");
    el(".a").blur();
    wait(CLOSE);
    expect(card()).toBeNull();
  });

  it("closes on Escape without moving focus, and stays closed", async () => {
    const { el, card, wait, tabTo, escape, hover } = await render();
    tabTo(".a");
    wait(OPEN);
    escape(el(".a"));
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(el(".a"));
    hover(".a");
    wait(OPEN);
    expect(card()).toBe("a");
    escape(el(".a"));
    hover(".a em");
    wait(OPEN);
    expect(card()).toBeNull();
  });

  it("drops a pending card on Escape", async () => {
    const { el, card, wait, tabTo, escape } = await render();
    tabTo(".a");
    escape(el(".a"));
    wait(OPEN);
    expect(card()).toBeNull();
  });

  it("closes on scroll, a click on the link and navigation", async () => {
    const { fixture, el, card, open, unhover } = await render();
    open(".a");
    document.dispatchEvent(new Event("scroll"));
    expect(card()).toBeNull();
    unhover(".a");
    open(".a");
    el(".a").addEventListener("click", (event) => event.preventDefault());
    el(".a").click();
    expect(card()).toBeNull();
    unhover(".a");
    open(".a");
    expect(card()).toBe("a");
    await TestBed.inject(Router).navigateByUrl("/");
    expect(card()).toBeNull();
    expect(fixture.componentInstance.closes).toBe(3);
  });

  it("fades out before it is removed, out of the pointer's way", async () => {
    const { card, hover, unhover, wait } = await render();
    let faded: () => void = () => undefined;
    const finished = new Promise<void>((resolve) => {
      faded = resolve;
    });
    Object.defineProperty(HTMLElement.prototype, "getAnimations", {
      configurable: true,
      value: () => [{ finished }],
    });
    try {
      hover(".a");
      wait(OPEN);
      unhover(".a");
      wait(CLOSE);
      expect(card()).toBe("a");
      expect(
        document.querySelector("dsw-hover-card.is-leaving"),
      ).not.toBeNull();
      faded();
      await vi.advanceTimersByTimeAsync(0);
      expect(card()).toBeNull();
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, "getAnimations");
    }
  });

  it("goes with its host", async () => {
    const { fixture, card, open, hover, wait } = await render();
    open(".a");
    hover(".b");
    fixture.componentInstance.shown.set(false);
    fixture.detectChanges();
    expect(card()).toBeNull();
    wait(OPEN);
    expect(card()).toBeNull();
  });
});
