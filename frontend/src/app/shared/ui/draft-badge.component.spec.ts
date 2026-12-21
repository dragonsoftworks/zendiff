import { TestBed } from "@angular/core/testing";
import { DraftBadgeComponent } from "./draft-badge.component";

describe("DraftBadgeComponent", () => {
  it("shows the Draft label", () => {
    const fixture = TestBed.createComponent(DraftBadgeComponent);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe(
      "Draft",
    );
  });
});
