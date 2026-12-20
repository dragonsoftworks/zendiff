import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ConnectionsFacade } from "../data/connections.facade";
import { ConnectionsPage } from "./connections.page";

describe("ConnectionsPage", () => {
  function setup() {
    const rows = signal([
      { id: "a", name: "Work", detail: "https://x/acme · Core" },
      { id: "b", name: "Home", detail: "https://x/me · Pets" },
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConnectionsFacade, useValue: { rows } },
      ],
    });
    const fixture = TestBed.createComponent(ConnectionsPage);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return { fixture, rows };
  }

  it("lists name and detail, edit links and the count", () => {
    const { fixture } = setup();
    const el = fixture.nativeElement as HTMLElement;
    const rows = el.querySelectorAll(".row");
    expect(rows[0]?.querySelector(".name")?.textContent).toBe("Work");
    expect(rows[0]?.querySelector(".detail")?.textContent).toBe(
      "https://x/acme · Core",
    );
    expect(rows[1]?.querySelector("a.edit")?.getAttribute("href")).toBe(
      "/connections/b",
    );
    expect(TestBed.inject(FooterStatus).text()).toBe("2 connections");
    el.remove();
  });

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

  it("goes back on Escape", () => {
    const { fixture } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(navigate).toHaveBeenCalledWith(["/review"]);
    fixture.nativeElement.remove();
  });
});
