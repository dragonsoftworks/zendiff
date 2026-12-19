import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FooterStatus } from "./footer-status";

describe("FooterStatus", () => {
  it("shows the registered source and nothing once it is cleared", () => {
    const status = TestBed.inject(FooterStatus);
    expect(status.text()).toBe("");
    const url = signal("https://x/pr/1");
    status.setSource(url);
    expect(status.text()).toBe("https://x/pr/1");
    url.set("https://x/pr/2");
    expect(status.text()).toBe("https://x/pr/2");
    status.setSource(undefined);
    expect(status.text()).toBe("");
  });
});
