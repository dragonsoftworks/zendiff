import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { FooterStatus } from "../../../core/shell/footer-status";
import { AppError } from "../../../shared/util/app-error";
import { ConnectionsFacade } from "../data/connections.facade";
import { ConnectionsPage } from "./connections.page";

function setup(opts?: {
  loading?: boolean;
  listError?: AppError | undefined;
  rows?: { id: string; name: string; detail: string }[];
}) {
  const rows = signal(
    opts?.rows ?? [
      { id: "a", name: "Work", detail: "https://x/acme · Core" },
      { id: "b", name: "Home", detail: "https://x/me · Pets" },
    ],
  );
  const loading = signal(opts?.loading ?? false);
  const listError = signal<AppError | undefined>(opts?.listError);
  const reload = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ConnectionsFacade,
        useValue: { rows, loading, listError, reload },
      },
    ],
  });
  const fixture = TestBed.createComponent(ConnectionsPage);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  return { fixture, rows, loading, listError, reload };
}

describe("ConnectionsPage navigation", () => {
  it("moves focus between rows with the arrow keys", () => {
    const { fixture } = setup();
    const el = fixture.nativeElement as HTMLElement;
    const edits = el.querySelectorAll<HTMLElement>("a.edit");
    edits[0]?.focus();
    el.querySelector("ul")?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    expect(document.activeElement).toBe(edits[1]);
    el.remove();
  });

  it("names each connection in the edit link aria-label", () => {
    const { fixture } = setup();
    const edits = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        "a.edit",
      ),
    );
    expect(edits.map((e) => e.getAttribute("aria-label"))).toEqual([
      "Edit Work",
      "Edit Home",
    ]);
    fixture.nativeElement.remove();
  });

  it("goes back on Escape unless already handled by another control", () => {
    const { fixture } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    const prevented = new KeyboardEvent("keydown", {
      key: "Escape",
      cancelable: true,
    });
    prevented.preventDefault();
    document.dispatchEvent(prevented);
    expect(navigate).not.toHaveBeenCalled();

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(navigate).toHaveBeenCalledWith(["/review"]);
    fixture.nativeElement.remove();
  });
});

describe("ConnectionsPage states", () => {
  it("shows skeleton rows while loading and an error message with Retry on failure", () => {
    const { fixture, loading, listError, reload } = setup({
      rows: [],
      loading: true,
    });
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(".skeleton-row"),
    ).not.toBeNull();
    loading.set(false);
    listError.set(new AppError(500, "network.unreachable", "down"));
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector("app-error-message")
        ?.textContent?.trim(),
    ).toBe("The local backend is not reachable.");
    (
      (fixture.nativeElement as HTMLElement).querySelector(
        "button.retry",
      ) as HTMLButtonElement
    ).click();
    expect(reload).toHaveBeenCalledTimes(1);
    fixture.nativeElement.remove();
  });

  it("reports the singular, plural and formatted connection count in the footer", () => {
    const { fixture, rows } = setup();
    expect(TestBed.inject(FooterStatus).text()).toBe("2 connections");
    rows.set([{ id: "a", name: "Work", detail: "https://x/acme · Core" }]);
    expect(TestBed.inject(FooterStatus).text()).toBe("1 connection");
    rows.set(
      Array.from({ length: 1000 }, (_, i) => ({
        id: `c${i}`,
        name: `Conn ${i}`,
        detail: "https://x · Core",
      })),
    );
    expect(TestBed.inject(FooterStatus).text()).toBe("1,000 connections");
    fixture.nativeElement.remove();
  });
});
