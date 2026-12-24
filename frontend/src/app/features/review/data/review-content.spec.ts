import type { FileContentResponse } from "../../../api";
import { recorded } from "../../../../testing/recorded.testing";
import reviewContent from "../../../../testing/recorded/reviewContent.json";
import { createContentCache } from "./review-content";

const ref = { path: "a.ts", commit: "c1", objectId: "o1" };
const response = recorded<FileContentResponse>(reviewContent);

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

  it("drops the least recently used content beyond its cap", async () => {
    const cache = createContentCache(() => Promise.resolve(response), 2);
    const a = { path: "a", commit: "c", objectId: "oa" };
    const b = { path: "b", commit: "c", objectId: "ob" };
    const c = { path: "c", commit: "c", objectId: "oc" };
    await cache.load(a);
    await cache.load(b);
    await cache.load(a);
    await cache.load(c);
    expect(cache.has(a)).toBe(true);
    expect(cache.has(b)).toBe(false);
    expect(cache.ready(b)).toBe(false);
    expect(cache.has(c)).toBe(true);
  });
});
