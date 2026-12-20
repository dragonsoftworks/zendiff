import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { switcherStub } from "../data/review.testing";
import {
  apiStub,
  provideApi,
  reviewResponse,
} from "../data/review-page.testing";
import { ReviewPage } from "./review.page";

async function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideApi(apiStub(reviewResponse())),
      {
        provide: ConnectionSwitcher,
        useValue: { ...switcherStub(), providers: signal([]) },
      },
    ],
  });
  const fixture = TestBed.createComponent(ReviewPage);
  fixture.componentRef.setInput("repositoryId", "r1");
  fixture.componentRef.setInput("id", "42");
  fixture.detectChanges();
  await fixture.whenStable();
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
  await fixture.whenStable();
}

describe("ReviewPage open in browser", () => {
  it("opens the pull request web page through a plain anchor click on o", async () => {
    await setup();
    const hrefs: string[] = [];
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        hrefs.push(this.href);
      });
    try {
      const event = new KeyboardEvent("keydown", {
        key: "o",
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(hrefs).toEqual(["https://example.test/7"]);
    } finally {
      click.mockRestore();
    }
  });
});
