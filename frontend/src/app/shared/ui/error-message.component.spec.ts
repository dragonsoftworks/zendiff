import { TestBed } from "@angular/core/testing";
import { AppError } from "../util/app-error";
import { ErrorMessageComponent } from "./error-message.component";

async function render(error: AppError): Promise<string> {
  const fixture = TestBed.createComponent(ErrorMessageComponent);
  fixture.componentRef.setInput("error", error);
  await fixture.whenStable();
  return (fixture.nativeElement as HTMLElement).textContent ?? "";
}

describe("ErrorMessageComponent", () => {
  it("shows the wait when the server sent Retry-After", async () => {
    const text = await render(
      new AppError(503, "github.throttled", "Slow down.", {}, 30),
    );
    expect(text).toContain("Slow down.");
    expect(text).toContain("Try again in 30 s.");
  });

  it("shows no wait without Retry-After", async () => {
    const text = await render(new AppError(500, "x.failed", "Failed."));
    expect(text).not.toContain("Try again");
  });
});
