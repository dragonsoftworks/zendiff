import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { FooterStatus } from "./footer-status";
import { ShellComponent } from "./shell.component";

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
});
