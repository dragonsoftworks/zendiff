// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DEFAULT_SAVE_DELAY_MS, SaveState, saveQueue } from "./save-queue";

interface Pending {
  resolve: (value: { version: number }) => void;
  reject: (reason: unknown) => void;
}

function setup(autosaveOn?: boolean) {
  let text = "";
  const calls: Array<{ text: string; version: number }> = [];
  const pending: Pending[] = [];
  const save = (
    snapshot: { text: string },
    version: number,
  ): Promise<{ version: number }> => {
    calls.push({ text: snapshot.text, version });
    return new Promise((resolve, reject) => {
      pending.push({ resolve, reject });
    });
  };
  const autosave = autosaveOn === undefined ? undefined : signal(autosaveOn);
  TestBed.configureTestingModule({});
  const queue = TestBed.runInInjectionContext(() =>
    saveQueue({
      save,
      read: () => ({ text }),
      ...(autosave === undefined ? {} : { autosave }),
    }),
  );
  const settle = async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  };
  return {
    queue,
    calls,
    pending,
    autosave,
    settle,
    edit(value: string) {
      text = value;
      queue.edited();
    },
  };
}

describe("saveQueue saving", () => {
  it("saves the snapshot with the current version and marks saved", async () => {
    const { queue, calls, pending, settle, edit } = setup();
    edit("a");
    expect(queue.dirty()).toBe(true);
    const run = queue.flush();
    await settle();
    expect(calls).toEqual([{ text: "a", version: 0 }]);
    expect(queue.state()).toBe(SaveState.SAVING);
    pending[0]?.resolve({ version: 2 });
    expect(await run).toBe(true);
    expect(queue.state()).toBe(SaveState.SAVED);
    expect(queue.version()).toBe(2);
    expect(queue.dirty()).toBe(false);
    expect(queue.error()).toBeUndefined();
  });
});

describe("saveQueue ordering", () => {
  it("runs overlapping flushes one at a time in order", async () => {
    const { queue, calls, pending, settle, edit } = setup();
    edit("a");
    const first = queue.flush();
    await settle();
    edit("b");
    const second = queue.flush();
    await settle();
    expect(calls).toEqual([{ text: "a", version: 0 }]);
    pending[0]?.resolve({ version: 2 });
    expect(await first).toBe(true);
    await settle();
    expect(calls).toEqual([
      { text: "a", version: 0 },
      { text: "b", version: 2 },
    ]);
    pending[1]?.resolve({ version: 3 });
    expect(await second).toBe(true);
    expect(queue.version()).toBe(3);
    expect(queue.state()).toBe(SaveState.SAVED);
    expect(queue.dirty()).toBe(false);
  });
});

describe("saveQueue edits during a save", () => {
  it("stays dirty when an edit lands during a save", async () => {
    const { queue, calls, pending, settle, edit } = setup();
    edit("a");
    const run = queue.flush();
    await settle();
    edit("b");
    pending[0]?.resolve({ version: 2 });
    expect(await run).toBe(true);
    expect(queue.version()).toBe(2);
    expect(queue.state()).toBe(SaveState.IDLE);
    expect(queue.dirty()).toBe(true);
    const next = queue.flush();
    await settle();
    expect(calls[1]).toEqual({ text: "b", version: 2 });
    pending[1]?.resolve({ version: 3 });
    expect(await next).toBe(true);
    expect(queue.state()).toBe(SaveState.SAVED);
    expect(queue.dirty()).toBe(false);
  });
});

describe("saveQueue conflict", () => {
  it("turns a conflict into stale and blocks saves until reset", async () => {
    const { queue, calls, pending, settle, edit } = setup();
    edit("a");
    const run = queue.flush();
    await settle();
    const conflict = { status: 409 };
    pending[0]?.reject(conflict);
    expect(await run).toBe(false);
    expect(queue.state()).toBe(SaveState.STALE);
    expect(queue.error()).toBe(conflict);
    expect(queue.dirty()).toBe(true);
    edit("b");
    expect(await queue.flush()).toBe(false);
    expect(await queue.retry()).toBe(false);
    await settle();
    expect(calls).toHaveLength(1);
    queue.reset(5);
    expect(queue.state()).toBe(SaveState.IDLE);
    expect(queue.error()).toBeUndefined();
    expect(queue.version()).toBe(5);
    expect(queue.dirty()).toBe(false);
    edit("c");
    const after = queue.flush();
    await settle();
    expect(calls[1]).toEqual({ text: "c", version: 5 });
    pending[1]?.resolve({ version: 6 });
    expect(await after).toBe(true);
    expect(queue.state()).toBe(SaveState.SAVED);
    expect(queue.version()).toBe(6);
  });
});

describe("saveQueue retry", () => {
  it("retries a failed save with the same edits", async () => {
    const { queue, calls, pending, settle, edit } = setup();
    edit("a");
    const run = queue.flush();
    await settle();
    const error = new Error("boom");
    pending[0]?.reject(error);
    expect(await run).toBe(false);
    expect(queue.state()).toBe(SaveState.FAILED);
    expect(queue.error()).toBe(error);
    expect(queue.dirty()).toBe(true);
    const again = queue.retry();
    await settle();
    expect(calls).toEqual([
      { text: "a", version: 0 },
      { text: "a", version: 0 },
    ]);
    pending[1]?.resolve({ version: 4 });
    expect(await again).toBe(true);
    expect(queue.state()).toBe(SaveState.SAVED);
    expect(queue.error()).toBeUndefined();
    expect(queue.version()).toBe(4);
    expect(queue.dirty()).toBe(false);
  });
});

describe("saveQueue discard and reset", () => {
  it("drops unsaved edits on discard and starts fresh on reset", async () => {
    const { queue, calls, pending, settle, edit } = setup();
    edit("a");
    edit("b");
    expect(queue.dirty()).toBe(true);
    await queue.discard();
    expect(queue.dirty()).toBe(false);
    expect(queue.state()).toBe(SaveState.IDLE);
    expect(queue.error()).toBeUndefined();
    expect(await queue.flush()).toBe(true);
    await settle();
    expect(calls).toHaveLength(0);
    edit("c");
    const run = queue.flush();
    await settle();
    pending[0]?.reject(new Error("boom"));
    expect(await run).toBe(false);
    expect(queue.state()).toBe(SaveState.FAILED);
    queue.reset(9);
    expect(queue.version()).toBe(9);
    expect(queue.state()).toBe(SaveState.IDLE);
    expect(queue.error()).toBeUndefined();
    expect(queue.dirty()).toBe(false);
  });
});

describe("saveQueue discard during a save", () => {
  it("keeps the version of the save in flight, so the next save does not conflict", async () => {
    const { queue, calls, pending, settle, edit } = setup();
    edit("a");
    const run = queue.flush();
    await settle();
    edit("b");
    const discarded = queue.discard();
    pending[0]?.resolve({ version: 5 });
    expect(await run).toBe(true);
    await discarded;
    expect(queue.dirty()).toBe(false);
    expect(queue.version()).toBe(5);
    edit("c");
    const next = queue.flush();
    await settle();
    expect(calls.at(-1)).toEqual({ text: "c", version: 5 });
    pending[1]?.resolve({ version: 6 });
    expect(await next).toBe(true);
  });
});

describe("saveQueue autosave", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces edits and saves after the delay when on", async () => {
    const { queue, calls, pending, settle, edit } = setup(true);
    edit("a");
    TestBed.tick();
    vi.advanceTimersByTime(DEFAULT_SAVE_DELAY_MS - 1);
    TestBed.tick();
    await settle();
    expect(calls).toHaveLength(0);
    vi.advanceTimersByTime(1);
    TestBed.tick();
    await settle();
    expect(calls).toEqual([{ text: "a", version: 0 }]);
    pending[0]?.resolve({ version: 1 });
    await settle();
    expect(queue.state()).toBe(SaveState.SAVED);
    expect(queue.dirty()).toBe(false);
  });

  it("holds changes while off and saves them once turned on", async () => {
    const { queue, calls, pending, autosave, settle, edit } = setup(false);
    edit("a");
    TestBed.tick();
    vi.advanceTimersByTime(DEFAULT_SAVE_DELAY_MS * 2);
    TestBed.tick();
    await settle();
    expect(calls).toHaveLength(0);
    expect(queue.dirty()).toBe(true);
    expect(queue.state()).toBe(SaveState.IDLE);
    autosave?.set(true);
    TestBed.tick();
    await settle();
    expect(calls).toEqual([{ text: "a", version: 0 }]);
    pending[0]?.resolve({ version: 1 });
    await settle();
    expect(queue.state()).toBe(SaveState.SAVED);
  });
});
