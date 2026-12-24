import { host } from "../../../shared/util/dom.testing";
import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { TopBar } from "../../../core/shell/top-bar";
import { find } from "./connection-form.testing";
import { WelcomePage } from "./welcome.page";

describe("WelcomePage", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it("focuses Add connection on load", () => {
    const fixture = TestBed.createComponent(WelcomePage);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    TestBed.tick();
    const button = find(host(fixture), "button.add", HTMLButtonElement);
    expect(document.activeElement).toBe(button);
    fixture.nativeElement.remove();
  });

  it("navigates to add connection on Enter outside interactive elements", () => {
    const fixture = TestBed.createComponent(WelcomePage);
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(navigate).toHaveBeenCalledWith(["/connections/new"]);

    navigate.mockClear();
    const button = find(host(fixture), "button.add", HTMLButtonElement);
    button.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(navigate).not.toHaveBeenCalled();
  });

  it("ignores Enter pressed inside an open overlay", () => {
    const fixture = TestBed.createComponent(WelcomePage);
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    fixture.detectChanges();
    const pane = document.createElement("div");
    pane.className = "cdk-overlay-container";
    document.body.append(pane);
    pane.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(navigate).not.toHaveBeenCalled();
    pane.remove();
    fixture.nativeElement.remove();
  });

  it("sets bare top bar and hints while mounted and clears them on destroy", () => {
    const topBar = TestBed.inject(TopBar);
    const hints = TestBed.inject(ShortcutHints);
    const fixture = TestBed.createComponent(WelcomePage);
    fixture.detectChanges();
    expect(topBar.bare()).toBe(true);
    expect(hints.hints()).toBe("Enter Add connection");
    fixture.destroy();
    expect(topBar.bare()).toBe(false);
    expect(hints.hints()).toBe("");
  });
});
