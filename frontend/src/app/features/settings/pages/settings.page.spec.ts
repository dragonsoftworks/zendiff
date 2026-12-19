import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { AppError } from "../../../shared/util/app-error";
import { SettingsFacade } from "../data/settings.facade";
import { SettingsPage } from "./settings.page";

type Row = ReturnType<SettingsFacade["settings"]>[number];

function render(state: {
  settings?: Row[];
  complete?: boolean;
  error?: AppError;
}): HTMLElement {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: SettingsFacade,
        useValue: {
          loading: signal(false),
          settings: signal(state.settings ?? []),
          complete: signal(state.complete ?? false),
          error: signal(state.error),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(SettingsPage);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function lines(el: HTMLElement): string[] {
  return Array.from(el.querySelectorAll("li")).map((li) =>
    (li.textContent ?? "").replace(/\s+/g, " ").trim(),
  );
}

describe("SettingsPage", () => {
  it("tells an unset, a set and a set-but-broken setting apart", () => {
    const el = render({
      settings: [
        { key: "a", required: true, set: false },
        { key: "b", required: true, set: true },
        { key: "c", required: true, set: true, works: false },
        { key: "d", required: true, set: true, works: true },
      ],
    });
    expect(lines(el)).toEqual([
      "a: not set",
      "b: set",
      "c: set, not working",
      "d: works",
    ]);
    expect(el.textContent).toContain("Some required settings are missing.");
  });

  it("reports a complete setup", () => {
    expect(render({ complete: true }).textContent).toContain(
      "Setup is complete.",
    );
  });

  it("shows the error when the status call fails", () => {
    const el = render({ error: new AppError(500, "http.500", "Boom") });
    expect(el.querySelector("[role=alert]")).not.toBeNull();
  });
});
