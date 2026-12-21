import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "../connections/connection-switcher";
import { shellSwitcherStub } from "../connections/connection-switcher.testing";
import { ShellComponent } from "./shell.component";
import { CLOCK, SyncStatus } from "./sync-status";

const start = 1_000_000_000_000;
let now = start;

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ConnectionSwitcher,
        useValue: shellSwitcherStub(),
      },
      { provide: CLOCK, useValue: () => now },
    ],
  });
  const fixture = TestBed.createComponent(ShellComponent);
  const loadedAt = signal<number | undefined>(start);
  const refreshing = signal(false);
  const stale = signal(false);
  const refresh = vi.fn();
  TestBed.inject(SyncStatus).setSource({
    loadedAt,
    refreshing,
    refresh,
    stale,
  });
  fixture.detectChanges();
  return { fixture, refresh, refreshing, stale };
}

function text(fixture: { nativeElement: HTMLElement }): string {
  return (fixture.nativeElement.querySelector(".synced") as HTMLElement)
    .textContent;
}

beforeEach(() => {
  now = start;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("ShellComponent sync status", () => {
  it("shows the age of the last load from the injected clock", () => {
    const { fixture } = setup();
    expect(text(fixture)).toBe("Synced just now");
    now = start + 60_000;
    vi.advanceTimersByTime(30_000);
    fixture.detectChanges();
    expect(text(fixture)).toContain("Synced 1");
  });

  it("says Last synced while the rows are stale, just now and after a minute", () => {
    const { fixture, stale } = setup();
    stale.set(true);
    fixture.detectChanges();
    expect(text(fixture)).toBe("Last synced just now");
    now = start + 60_000;
    vi.advanceTimersByTime(30_000);
    fixture.detectChanges();
    expect(text(fixture)).toMatch(/^Last synced .*1/);
  });

  it("calls the page's reload when the refresh button is pressed", () => {
    const { fixture, refresh } = setup();
    (
      fixture.nativeElement.querySelector(".refresh") as HTMLButtonElement
    ).click();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("shows Refreshing… while a background refresh is in flight", () => {
    const { fixture, refreshing } = setup();
    refreshing.set(true);
    fixture.detectChanges();
    expect(text(fixture)).toBe("Refreshing…");
    refreshing.set(false);
    fixture.detectChanges();
    expect(text(fixture)).toBe("Synced just now");
  });
});

describe("ShellComponent sync visibility", () => {
  it("hides the sync controls when no page registered a source", () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub(),
        },
        { provide: CLOCK, useValue: () => 1_000_000_000_000 },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    TestBed.inject(SyncStatus).setSource(undefined);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".refresh")).toBeNull();
  });
});
