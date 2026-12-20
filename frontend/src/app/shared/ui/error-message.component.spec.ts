import { TestBed } from "@angular/core/testing";
import { AppError } from "../util/app-error";
import { ErrorMessageComponent } from "./error-message.component";

async function render(error: AppError): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(ErrorMessageComponent);
  fixture.componentRef.setInput("error", error);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe("ErrorMessageComponent", () => {
  it("shows the wait when the server sent Retry-After", async () => {
    const text = (
      await render(new AppError(503, "github.throttled", "Slow down.", {}, 30))
    ).textContent;
    expect(text).toContain("Slow down.");
    expect(text).toContain("Try again in 30 s.");
  });

  it("shows no wait without Retry-After", async () => {
    const text = (await render(new AppError(500, "x.failed", "Failed.")))
      .textContent;
    expect(text).not.toContain("Try again");
  });

  it("names missing scopes and shows a plain Create token link", async () => {
    const el = await render(
      new AppError(403, "review.forbidden", "Missing scope", {}, undefined, {
        requiredScopes: ["Code (Read & Write)"],
        tokenPageUrl: "https://dev.azure.com/acme/_usersSettings/tokens",
      }),
    );
    expect(el.textContent).toContain("The token lacks Code (Read & Write).");
    const link = el.querySelector("a.token-link") as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe("Create token");
    expect(link.getAttribute("href")).toBe(
      "https://dev.azure.com/acme/_usersSettings/tokens",
    );
    expect(link.hasAttribute("target")).toBe(false);
  });

  it("omits the Create token link when tokenPageUrl is absent or unsafe", async () => {
    const el = await render(
      new AppError(
        403,
        "connections.forbidden",
        "Missing scope",
        {},
        undefined,
        {
          requiredScopes: ["repo"],
          tokenPageUrl: "javascript:alert(1)",
        },
      ),
    );
    expect(el.textContent).toContain("The token lacks repo.");
    expect(el.querySelector("a.token-link")).toBeNull();
  });
});
