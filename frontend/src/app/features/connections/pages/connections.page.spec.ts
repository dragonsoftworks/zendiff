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

  it("reports the singular and plural connection count in the footer", () => {
    const { fixture, rows } = setup();
    expect(TestBed.inject(FooterStatus).text()).toBe("2 connections");
    rows.set([{ id: "a", name: "Work", detail: "https://x/acme · Core" }]);
    expect(TestBed.inject(FooterStatus).text()).toBe("1 connection");
    fixture.nativeElement.remove();
  });
});
