import { BreakpointObserver, type BreakpointState } from "@angular/cdk/layout";
import { TestBed } from "@angular/core/testing";
import { BehaviorSubject } from "rxjs";
import { Layout, WindowClass } from "./window-class";

function state(medium: boolean, expanded: boolean): BreakpointState {
  return {
    matches: medium || expanded,
    breakpoints: {
      "(min-width: 37.5em)": medium,
      "(min-width: 52.5em)": expanded,
    },
  };
}

describe("Layout", () => {
  it("maps BreakpointObserver matches to Material 3 window classes", () => {
    const subject = new BehaviorSubject<BreakpointState>(state(false, false));
    const observe = vi.fn(() => subject.asObservable());
    TestBed.configureTestingModule({
      providers: [{ provide: BreakpointObserver, useValue: { observe } }],
    });

    const layout = TestBed.inject(Layout);
    expect(observe).toHaveBeenCalledWith([
      "(min-width: 37.5em)",
      "(min-width: 52.5em)",
      "(min-width: 75em)",
    ]);
    expect(layout.windowClass()).toBe(WindowClass.Compact);

    subject.next(state(true, false));
    expect(layout.windowClass()).toBe(WindowClass.Medium);

    subject.next(state(true, true));
    expect(layout.windowClass()).toBe(WindowClass.Expanded);

    subject.next(state(false, false));
    expect(layout.windowClass()).toBe(WindowClass.Compact);
  });
});
