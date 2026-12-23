// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { resource, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { keepPrevious } from "./keep-previous";

function setup(withKey = false) {
  const kind = signal("a");
  const id = signal<number | undefined>(1);
  const gates = new Map<number, (v: string) => void>();
  const res = TestBed.runInInjectionContext(() =>
    resource({
      params: id,
      loader: ({ params }) =>
        new Promise<string>((done) => gates.set(params, done)),
    }),
  );
  const kept = TestBed.runInInjectionContext(() =>
    keepPrevious(res, withKey ? { resetOn: kind } : {}),
  );
  const settle = async (n: number, v: string) => {
    TestBed.tick();
    gates.get(n)?.(v);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    TestBed.tick();
  };
  return { id, kind, res, kept, settle };
}

describe("keepPrevious", () => {
  it("is undefined until the first load resolves", async () => {
    const { kept, settle } = setup();
    TestBed.tick();
    expect(kept()).toBeUndefined();
    await settle(1, "one");
    expect(kept()).toBe("one");
  });

  it("keeps the last value while new params load", async () => {
    const { id, res, kept, settle } = setup();
    await settle(1, "one");
    expect(kept()).toBe("one");
    id.set(2);
    TestBed.tick();
    expect(res.hasValue()).toBe(false);
    expect(kept()).toBe("one");
    await settle(2, "two");
    expect(kept()).toBe("two");
  });

  it("clears when the params go away", async () => {
    const { id, kept, settle } = setup();
    await settle(1, "one");
    id.set(undefined);
    TestBed.tick();
    expect(kept()).toBeUndefined();
  });

  it("keeps the last value when nothing read it before params changed", async () => {
    const { id, kept, settle } = setup();
    await settle(1, "one");
    id.set(2);
    TestBed.tick();
    expect(kept()).toBe("one");
  });
});

describe("keepPrevious resetOn and errors", () => {
  it("clears the kept value when the resetOn key changes", async () => {
    const { id, kind, kept, settle } = setup(true);
    await settle(1, "one");
    kind.set("b");
    id.set(2);
    TestBed.tick();
    expect(kept()).toBeUndefined();
    await settle(2, "two");
    expect(kept()).toBe("two");
  });

  it("clears on a key change even when nothing read it before", async () => {
    const { id, kind, kept, settle } = setup(true);
    await settle(1, "one");
    kind.set("b");
    id.set(2);
    TestBed.tick();
    TestBed.tick();
    expect(kept()).toBeUndefined();
  });

  it("keeps the value while the resetOn key is unchanged", async () => {
    const { id, kept, settle } = setup(true);
    await settle(1, "one");
    id.set(2);
    TestBed.tick();
    expect(kept()).toBe("one");
  });

  it("clears the kept value on error", async () => {
    const id = signal(1);
    const res = TestBed.runInInjectionContext(() =>
      resource({
        params: id,
        loader: ({ params }) =>
          params === 1
            ? Promise.resolve("one")
            : Promise.reject(new Error("x")),
      }),
    );
    const kept = TestBed.runInInjectionContext(() => keepPrevious(res));
    for (let i = 0; i < 6; i++) {
      TestBed.tick();
      await Promise.resolve();
    }
    expect(kept()).toBe("one");
    id.set(2);
    for (let i = 0; i < 6; i++) {
      TestBed.tick();
      await Promise.resolve();
    }
    expect(res.status()).toBe("error");
    expect(kept()).toBeUndefined();
  });
});
