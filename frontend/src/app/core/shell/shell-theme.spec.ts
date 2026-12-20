import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "./connection-switcher";
import { shellSwitcherStub } from "./connection-switcher.testing";
import { ShellComponent } from "./shell.component";

describe("ShellComponent theme toggle", () => {
  afterEach(() => document.documentElement.classList.remove("light"));

  it("flips the light class on html", () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub(),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector(
      ".theme",
    ) as HTMLButtonElement;
    button.click();
    expect(document.documentElement.classList.contains("light")).toBe(true);
    button.click();
    expect(document.documentElement.classList.contains("light")).toBe(false);
  });
});
