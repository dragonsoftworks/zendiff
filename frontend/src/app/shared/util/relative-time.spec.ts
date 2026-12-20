import { formatCompactAge, formatRelativeTime } from "./relative-time";

describe("formatRelativeTime", () => {
  const now = Date.parse("2026-01-02T12:00:00Z");

  it("formats minutes, hours and days with auto numeric style by default", () => {
    expect(formatRelativeTime(now - 5 * 60_000, now, "en")).toBe("5m ago");
    expect(formatRelativeTime(now - 2 * 3_600_000, now, "en")).toBe("2h ago");
    expect(formatRelativeTime(now - 3 * 86_400_000, now, "en")).toBe("3d ago");
  });

  it("keeps minutes and uses always numeric style when requested", () => {
    expect(
      formatRelativeTime(now - 90 * 60_000, now, "en", {
        numeric: "always",
        minutesOnly: true,
      }),
    ).toBe("90m ago");
    expect(
      formatRelativeTime(now, now, "en", {
        numeric: "always",
        minutesOnly: true,
      }),
    ).toBe("0m ago");
  });

  it("formats compact ages without ago or this minute", () => {
    expect(formatCompactAge(now, now, "en")).toBe("0m");
    expect(formatCompactAge(now - 5 * 60_000, now, "en")).toBe("5m");
    expect(formatCompactAge(now - 2 * 3_600_000, now, "en")).toBe("2h");
    expect(formatCompactAge(now - 3 * 86_400_000, now, "en")).toBe("3d");
  });

  it("returns an empty string instead of throwing on a malformed time", () => {
    expect(formatRelativeTime(Number.NaN, now, "en")).toBe("");
    expect(formatCompactAge(Number.NaN, now, "en")).toBe("");
  });

  it("builds one RelativeTimeFormat per locale and numeric mode", () => {
    const spy = vi.spyOn(Intl, "RelativeTimeFormat");
    try {
      formatRelativeTime(now - 60_000, now, "de");
      formatRelativeTime(now - 120_000, now, "de");
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });
});
