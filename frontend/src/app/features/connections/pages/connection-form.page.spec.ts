import { TestBed } from "@angular/core/testing";
import { ConnectionFormPage } from "./connection-form.page";

describe("ConnectionFormPage", () => {
  it("shows the heading", () => {
    const fixture = TestBed.createComponent(ConnectionFormPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("h1").textContent).toBe(
      "Add connection",
    );
  });
});
