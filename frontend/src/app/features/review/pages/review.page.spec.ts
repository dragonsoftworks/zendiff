import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { TopBar } from "../../../core/shell/top-bar";
import { switcherStub } from "../data/review.testing";
import {
  apiStub,
  provideApi,
  reviewResponse,
} from "../data/review-page.testing";
import { ReviewPage } from "./review.page";

async function setup() {
  const api = apiStub(reviewResponse());
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideApi(api),
      {
        provide: ConnectionSwitcher,
        useValue: { ...switcherStub(), providers: signal([]) },
      },
    ],
  });
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, "navigate").mockResolvedValue(true);
  const fixture = TestBed.createComponent(ReviewPage);
  fixture.componentRef.setInput("repositoryId", "r1");
  fixture.componentRef.setInput("id", "42");
  fixture.detectChanges();
  await fixture.whenStable();
  return {
    api,
    fixture,
    navigate,
    topBar: TestBed.inject(TopBar),
    hints: TestBed.inject(ShortcutHints),
  };
}

function key(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe("ReviewPage", () => {
  it("loads the review named by the route inputs once", async () => {
    const { api } = await setup();
    expect(api.reviewGet).toHaveBeenCalledTimes(1);
    expect(api.reviewGet).toHaveBeenCalledWith("r1", 42);
  });

  it("registers the top-bar back link, plain connection label, and hints and clears them on destroy", async () => {
    const { fixture, topBar, hints } = await setup();
    expect(topBar.back()).toEqual({
      label: "Back to Inbox",
      shortcut: "Esc",
      route: "/review",
    });
    expect(topBar.connection()).toBe("Acme");
    expect(hints.hints()).toContain("Esc Back");

    fixture.destroy();
    expect(topBar.back()).toBeUndefined();
    expect(topBar.connection()).toBeUndefined();
    expect(hints.hints()).toBe("");
  });

  it("navigates back to the inbox on Escape, unless prevented or inside an overlay", async () => {
    const { navigate } = await setup();
    const prevented = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    prevented.preventDefault();
    document.body.dispatchEvent(prevented);
    expect(navigate).not.toHaveBeenCalled();

    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    document.body.appendChild(menu);
    try {
      key(menu, { key: "Escape" });
      expect(navigate).not.toHaveBeenCalled();
    } finally {
      menu.remove();
    }

    const esc = key(document.body, { key: "Escape" });
    expect(esc.defaultPrevented).toBe(true);
    expect(navigate).toHaveBeenCalledWith(["/review"]);
  });

  it("collapses and re-expands the changed-files pane from the toggle button", async () => {
    const { fixture } = await setup();
    const el = fixture.nativeElement as HTMLElement;
    const toggle = el.querySelector("button.toggle-files") as HTMLButtonElement;
    const filesPane = el.querySelector(".start") as HTMLElement;

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(filesPane.hidden).toBe(false);

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(filesPane.hidden).toBe(true);

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(filesPane.hidden).toBe(false);
  });
});
