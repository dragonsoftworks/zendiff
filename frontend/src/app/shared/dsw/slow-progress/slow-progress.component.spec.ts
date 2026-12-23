// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { SlowProgressComponent } from "./slow-progress.component";

@Component({
  imports: [SlowProgressComponent],
  template: `<dsw-slow-progress [loading]="loading()" [delay]="delay" />`,
})
class Host {
  readonly loading = signal(false);
  readonly delay = 300;
}

function setup() {
  vi.useFakeTimers();
  const fixture = TestBed.createComponent(Host);
  const el: HTMLElement = fixture.nativeElement;
  const bar = () => el.querySelector("mat-progress-bar");
  const flush = () => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  return { fixture, bar, flush };
}

describe("SlowProgressComponent", () => {
  afterEach(() => vi.useRealTimers());

  it("draws nothing before the delay and the bar after it", () => {
    const { fixture, bar, flush } = setup();
    fixture.componentInstance.loading.set(true);
    flush();
    vi.advanceTimersByTime(299);
    flush();
    expect(bar()).toBeNull();
    vi.advanceTimersByTime(1);
    flush();
    expect(bar()).not.toBeNull();
  });

  it("never shows when loading ends before the delay", () => {
    const { fixture, bar, flush } = setup();
    fixture.componentInstance.loading.set(true);
    flush();
    vi.advanceTimersByTime(200);
    fixture.componentInstance.loading.set(false);
    flush();
    vi.advanceTimersByTime(500);
    flush();
    expect(bar()).toBeNull();
  });

  it("hides when loading ends", () => {
    const { fixture, bar, flush } = setup();
    fixture.componentInstance.loading.set(true);
    flush();
    vi.advanceTimersByTime(300);
    flush();
    expect(bar()).not.toBeNull();
    fixture.componentInstance.loading.set(false);
    flush();
    expect(bar()).toBeNull();
  });
});
