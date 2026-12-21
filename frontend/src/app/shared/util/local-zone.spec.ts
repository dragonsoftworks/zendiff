import { LOCAL_ZONE } from "./local-zone";

describe("LOCAL_ZONE", () => {
  it("is a zone name the date pipe accepts", () => {
    expect(LOCAL_ZONE).not.toBe("");
    expect(
      () => new Intl.DateTimeFormat("en", { timeZone: LOCAL_ZONE }),
    ).not.toThrow();
  });
});
