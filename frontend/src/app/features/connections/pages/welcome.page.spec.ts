import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { TopBar } from "../../../core/shell/top-bar";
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
    const button = fixture.nativeElement.querySelector(
      "button.add",
    ) as HTMLButtonElement;
    expect(document.activeElement).toBe(button);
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
