import { FileContentKind } from "../../../api";
import type { FileContentResponse } from "../../../api";
import { createContentCache } from "./review-content";

const ref = { path: "a.ts", commit: "c1", objectId: "o1" };
const response = { kind: FileContentKind.TEXT } as FileContentResponse;

describe("ContentCache", () => {
  it("is ready only once a fetch has arrived, not while it is in flight", async () => {
    let arrive: (value: FileContentResponse) => void = () => undefined;
    const cache = createContentCache(
      () => new Promise((resolve) => (arrive = resolve)),
    );
    const loading = cache.load(ref);
    expect(cache.has(ref)).toBe(true);
    expect(cache.ready(ref)).toBe(false);
    arrive(response);
    await loading;
    expect(cache.ready(ref)).toBe(true);
  });

  it("forgets a failed fetch", async () => {
    const cache = createContentCache(() => Promise.reject(new Error("down")));
    await expect(cache.load(ref)).rejects.toThrow("down");
    expect(cache.has(ref)).toBe(false);
    expect(cache.ready(ref)).toBe(false);
  });
});
