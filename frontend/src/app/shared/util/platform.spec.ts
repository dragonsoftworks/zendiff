import { isApplePlatform } from "./platform";

describe("isApplePlatform", () => {
  it("follows the user agent", () => {
    const agent = vi.spyOn(navigator, "userAgent", "get");
    agent.mockReturnValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)");
    expect(isApplePlatform()).toBe(true);
    agent.mockReturnValue("Mozilla/5.0 (X11; Linux x86_64)");
    expect(isApplePlatform()).toBe(false);
    agent.mockRestore();
  });
});
