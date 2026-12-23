// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ErrorMessageComponent } from "./error-message.component";

@Component({
  imports: [ErrorMessageComponent],
  template: `<dsw-error-message [message]="text"
    ><span class="extra"></span
  ></dsw-error-message>`,
})
class ProjectionHost {
  protected readonly text = "Missing scope.";
}

function elementOf(node: unknown): HTMLElement {
  if (!(node instanceof HTMLElement)) throw new Error("no element");
  return node;
}

async function render(inputs: Record<string, unknown>): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(ErrorMessageComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  return elementOf(fixture.nativeElement);
}

describe("ErrorMessageComponent", () => {
  it("shows the message as an alert, with the wait when the server sent Retry-After", async () => {
    const el = await render({ message: "Slow down.", retryAfterSeconds: 30 });
    expect(el.querySelector("[role=alert]")?.textContent).toContain(
      "Slow down.",
    );
    expect(el.textContent).toContain("Try again in 30 s.");
  });

  it("shows no wait without Retry-After", async () => {
    const el = await render({ message: "Failed." });
    expect(el.textContent).toContain("Failed.");
    expect(el.textContent).not.toContain("Try again");
  });

  it("renders nothing without a message", async () => {
    const el = await render({ retryAfterSeconds: 5 });
    expect(el.querySelector("[role=alert]")).toBeNull();
  });

  it("puts projected content inside the alert, after the text", async () => {
    const fixture = TestBed.createComponent(ProjectionHost);
    await fixture.whenStable();
    const alert = elementOf(fixture.nativeElement).querySelector(
      "[role=alert]",
    );
    expect(alert?.textContent).toContain("Missing scope.");
    expect(alert?.querySelector(".extra")).not.toBeNull();
  });
});
