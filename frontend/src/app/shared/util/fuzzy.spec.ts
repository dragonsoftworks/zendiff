import { fuzzyRank } from "./fuzzy";

describe("fuzzyRank", () => {
  const haystack = ["Billing Portal", "Api", "Web Portal"];

  it("returns nothing for a blank needle", () => {
    expect(fuzzyRank(haystack, "  ")).toEqual([]);
  });

  it("matches fuzzily and ranks, as indexes", () => {
    expect(fuzzyRank(haystack, "portal")).toEqual(
      expect.arrayContaining([0, 2]),
    );
    expect(fuzzyRank(haystack, "portal")).not.toContain(1);
  });

  it("matches terms out of order", () => {
    expect(fuzzyRank(haystack, "portal billing")).toEqual([0]);
  });

  it("returns nothing when nothing matches", () => {
    expect(fuzzyRank(haystack, "zzz")).toEqual([]);
  });
});
