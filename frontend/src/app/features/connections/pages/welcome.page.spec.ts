import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { ShellComponent } from "../../../core/shell/shell.component";
import { SyncStatus } from "../../../core/shell/sync-status";
import { WelcomePage } from "./welcome.page";

describe("WelcomePage", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: { items: () => [], activeName: () => "" },
        },
      ],
    });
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
    expect(button.textContent?.trim()).toBe("Add connection");
    fixture.nativeElement.remove();
  });

  it("opens the new connection form on click", () => {
    const fixture = TestBed.createComponent(WelcomePage);
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    (fixture.nativeElement.querySelector("button.add") as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(["/connections/new"]);
  });

  it("shows the bare top bar and no gear in the shell", () => {
    const shell = TestBed.createComponent(ShellComponent);
    TestBed.inject(SyncStatus).setSource({
      loadedAt: signal(1),
      refresh: () => undefined,
    });
    shell.detectChanges();
    const el = shell.nativeElement as HTMLElement;
    expect(el.querySelector(".connection")).not.toBeNull();
    expect(el.querySelector(".refresh")).not.toBeNull();
    const page = TestBed.createComponent(WelcomePage);
    page.detectChanges();
    shell.detectChanges();
    expect(el.querySelector(".connection")).toBeNull();
    expect(el.querySelector(".synced")).toBeNull();
    expect(el.querySelector(".refresh")).toBeNull();
    expect(el.querySelector(".theme")).not.toBeNull();
    expect(el.querySelector(".settings")).toBeNull();
    expect(el.querySelector(".hints")?.textContent).toBe(
      "Enter Add connection",
    );
    page.destroy();
    shell.detectChanges();
    expect(el.querySelector(".connection")).not.toBeNull();
  });
});
