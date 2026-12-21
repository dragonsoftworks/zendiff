import { TestBed } from "@angular/core/testing";
import { RenamedBadgeComponent } from "./renamed-badge.component";

describe("RenamedBadgeComponent", () => {
  it("shows the Renamed label", () => {
    const fixture = TestBed.createComponent(RenamedBadgeComponent);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe(
      "Renamed",
    );
  });
});
