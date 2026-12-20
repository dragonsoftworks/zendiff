import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { SyncStatus } from "../../../core/shell/sync-status";
import { TopBar } from "../../../core/shell/top-bar";
import { ThreadStatus } from "../data/threads";
import { makeThread } from "../data/threads.testing";
import { switcherStub } from "../data/review.testing";
import {
  apiStub,
  provideApi,
  reviewResponse,
} from "../data/review-page.testing";
import { ReviewPage } from "./review.page";
import { MonacoLoader } from "../../../shared/ui/diff-editor/monaco-loader";

async function setup(review = reviewResponse()) {
  const api = apiStub(review);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      // The page warms Monaco; these specs never show a diff, so it never loads.
      {
        provide: MonacoLoader,
        useValue: { load: () => new Promise(() => undefined) },
      },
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
    footer: TestBed.inject(FooterStatus),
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

  it("registers the top-bar back link, plain connection label, hints and footer and clears them on destroy", async () => {
    const base = reviewResponse();
    const { fixture, topBar, hints, footer } = await setup({
      ...base,
      pullRequest: { ...base.pullRequest, draft: true },
      threads: [
        makeThread({ id: "t1", status: ThreadStatus.OPEN }),
        makeThread({ id: "t2", status: ThreadStatus.OPEN }),
        makeThread({ id: "t3", status: ThreadStatus.OPEN }),
        makeThread({ id: "t4", status: ThreadStatus.RESOLVED }),
      ],
    });
    expect(topBar.back()).toEqual({
      label: "Back to Inbox",
      shortcut: "Esc",
      route: "/review",
    });
    expect(topBar.connection()).toBe("Acme");
    expect(hints.hints()).toContain("Esc Back");
    expect(footer.text()).toBe("Draft · 3 open threads · 1 resolved");

    fixture.destroy();
    expect(topBar.back()).toBeUndefined();
    expect(topBar.connection()).toBeUndefined();
    expect(hints.hints()).toBe("");
    expect(footer.text()).toBe("");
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
});

describe("ReviewPage layout", () => {
  it("has no button to hide the changed-files pane", async () => {
    const { fixture } = await setup();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector("button.toggle-files")).toBeNull();
    expect(el.querySelector(".start")).not.toBeNull();
  });
});

describe("ReviewPage sync status", () => {
  it("registers a sync source, refresh reloads the review, destroy clears it", async () => {
    const { api, fixture } = await setup();
    const sync = TestBed.inject(SyncStatus);
    expect(sync.available()).toBe(true);
    expect(sync.loadedAt()).toBeDefined();
    const calls = api.reviewGet.mock.calls.length;

    sync.refresh();
    await fixture.whenStable();

    expect(api.reviewGet.mock.calls.length).toBe(calls + 1);
    fixture.destroy();
    expect(sync.available()).toBe(false);
  });
});
