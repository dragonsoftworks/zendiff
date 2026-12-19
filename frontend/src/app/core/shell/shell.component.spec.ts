import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ShellComponent } from "./shell.component";

describe("ShellComponent", () => {
  it("renders the top bar with the settings link and the footer", async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ShellComponent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector(".logo")?.textContent).toBe("ZenDiff");
    expect(el.querySelector("a.settings")?.getAttribute("href")).toBe(
      "/settings",
    );
    expect(el.querySelector("footer")).not.toBeNull();
  });
});
