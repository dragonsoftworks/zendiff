import { TestBed } from "@angular/core/testing";
import { DraftBadgeComponent } from "./draft-badge.component";
import { host } from "../util/dom.testing";

describe("DraftBadgeComponent", () => {
  it("shows the Draft label", () => {
    const fixture = TestBed.createComponent(DraftBadgeComponent);
    fixture.detectChanges();
    expect(host(fixture).textContent?.trim()).toBe("Draft");
  });
});
