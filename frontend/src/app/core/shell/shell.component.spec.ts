import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { FooterStatus } from "./footer-status";
import { ShellComponent } from "./shell.component";
import { ShortcutHints } from "./shortcut-hints";

describe("ShellComponent", () => {
  it("shows the footer source text and follows it", () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ShellComponent);
    const text = signal("https://x/pr/1");
    TestBed.inject(FooterStatus).setSource(text);
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector(
      ".status",
    ) as HTMLElement;
    expect(status.textContent).toBe("https://x/pr/1");
    text.set("Loaded");
    fixture.detectChanges();
    expect(status.textContent).toBe("Loaded");
    TestBed.inject(FooterStatus).setSource(undefined);
    fixture.detectChanges();
    expect(status.textContent).toBe("");
  });

  it("shows the page's shortcut hints and clears them", () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ShellComponent);
    const hints = TestBed.inject(ShortcutHints);
    hints.setHints("A · B");
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector(".hints") as HTMLElement;
    expect(el.textContent).toBe("A · B");
    hints.setHints(undefined);
    fixture.detectChanges();
    expect(el.textContent).toBe("");
  });
});
