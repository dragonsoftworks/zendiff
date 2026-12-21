import { vi } from "vitest";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { MonacoLoader } from "../../../shared/ui/diff-editor/monaco-loader";
import { switcherStub } from "../data/review.testing";
import {
  apiStub,
  change,
  provideApi,
  reviewResponse,
} from "../data/review-page.testing";
import { ReviewPageFacade } from "../data/review-page.facade";
import { EntryKind } from "../data/review-page.model";
import { ReviewPage } from "./review.page";

async function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: MonacoLoader,
        useValue: { load: () => new Promise(() => undefined) },
      },
      provideApi(
        apiStub(
          reviewResponse({
            files: [change("a.ts"), change("b.ts"), change("a.spec.ts")],
          }),
        ),
      ),
      {
        provide: ConnectionSwitcher,
        useValue: { ...switcherStub(), providers: signal([]) },
      },
    ],
  });
  const fixture = TestBed.createComponent(ReviewPage);
  fixture.componentRef.setInput("repositoryId", "r1");
  fixture.componentRef.setInput("id", "42");
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await settle(fixture);
  return fixture;
}

async function settle(fixture: { detectChanges(): void }): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  }
}

function press(target: EventTarget, key: string): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

const active = (): string =>
  (document.activeElement as HTMLElement | null)?.textContent?.trim() ?? "";

describe("ReviewPage list keys", () => {
  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("focuses the selected Overview row on entering", async () => {
    const fixture = await setup();
    const overview = fixture.nativeElement.querySelector(".overview-row");
    expect(document.activeElement).toBe(overview);
    expect(overview.classList.contains("selected")).toBe(true);
  });

  it("walks Overview, then each file with arrows and j/k, skipping group headers", async () => {
    const fixture = await setup();
    const facade = fixture.debugElement.injector.get(ReviewPageFacade);
    const order: string[] = [];
    for (const k of ["ArrowDown", "j", "ArrowDown"]) {
      press(document.activeElement ?? document.body, k);
      await settle(fixture);
      const sel = facade.selected();
      order.push(sel.kind === EntryKind.File ? sel.path : sel.kind);
      expect(document.activeElement?.matches("app-changed-file-row")).toBe(
        true,
      );
    }
    expect(order).toEqual(["a.ts", "b.ts", "a.spec.ts"]);
    press(document.activeElement ?? document.body, "k");
    await settle(fixture);
    expect(facade.selectedFile()?.path).toBe("b.ts");
  });

  it("goes up from Overview to the filter and down again", async () => {
    const fixture = await setup();
    const filter = fixture.nativeElement.querySelector(
      "input.files-filter",
    ) as HTMLInputElement;
    press(document.activeElement ?? document.body, "ArrowUp");
    await settle(fixture);
    expect(document.activeElement).toBe(filter);
    press(filter, "j");
    expect(document.activeElement).toBe(filter);
    press(filter, "ArrowDown");
    await settle(fixture);
    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector(".overview-row"),
    );
  });

  it("ignores the keys while focus is in a textarea", async () => {
    const fixture = await setup();
    const facade = fixture.debugElement.injector.get(ReviewPageFacade);
    const area = document.createElement("textarea");
    document.body.appendChild(area);
    area.focus();
    for (const k of ["ArrowDown", "j", "ArrowUp", "k"]) {
      expect(press(area, k).defaultPrevented).toBe(false);
    }
    expect(facade.selected().kind).toBe(EntryKind.Overview);
    expect(active()).toBe("");
  });
});
