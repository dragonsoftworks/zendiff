// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import {
  computed,
  effect,
  signal,
  untracked,
  type Signal,
} from "@angular/core";
import { debouncedQuery } from "../debounced-query/debounced-query";

/** How long autosave pauses after the last edit before it saves. */
export const DEFAULT_SAVE_DELAY_MS = 1000;

export enum SaveState {
  IDLE = "idle",
  SAVING = "saving",
  SAVED = "saved",
  FAILED = "failed",
  STALE = "stale",
}

export interface SaveQueueOptions<T> {
  /** Writes `snapshot` against `version` and resolves with the new version. */
  readonly save: (
    snapshot: T,
    version: number,
  ) => Promise<{ readonly version: number }>;
  /** Reads the content to save when a save runs. */
  readonly read: () => T;
  /** Autosave runs only while this signal is true; omitted means no autosave. */
  readonly autosave?: Signal<boolean>;
  readonly delayMs?: number;
  /** A save failure that lost to a newer version: default HTTP 409 (`{ status: 409 }`). */
  readonly isConflict?: (error: unknown) => boolean;
}

export interface SaveQueue {
  readonly state: Signal<SaveState>;
  readonly error: Signal<unknown>;
  readonly dirty: Signal<boolean>;
  readonly version: Signal<number>;
  /** The writer changed the content. */
  edited(): void;
  /** Saves now; resolves to false when the save failed, was blocked by stale, or was discarded. */
  flush(): Promise<boolean>;
  /** Tries the failed save again. */
  retry(): Promise<boolean>;
  /** Drops unsaved edits; a stale session stays stale until `reset`. */
  discard(): Promise<void>;
  /** Starts a fresh session at `version`: clears edits, error and stale. */
  reset(version: number): void;
}

function isConflictStatus(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 409
  );
}

class SaveQueueStore<T> implements SaveQueue {
  private readonly savedVersion = signal(0);
  private readonly stateSignal = signal<SaveState>(SaveState.IDLE);
  private readonly errorSignal = signal<unknown>(undefined);
  private readonly revision = signal(0);
  private readonly savedRevision = signal(0);
  private readonly options: SaveQueueOptions<T>;
  private readonly isConflict: (error: unknown) => boolean;
  /** Bumped by `discard` and `reset`, so a save in flight leaves no trace. */
  private epoch = 0;
  private queue: Promise<unknown> = Promise.resolve();
  readonly dirty = computed(() => this.revision() !== this.savedRevision());
  readonly state = this.stateSignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();
  readonly version = this.savedVersion.asReadonly();

  constructor(options: SaveQueueOptions<T>) {
    this.options = options;
    this.isConflict = options.isConflict ?? isConflictStatus;
    const autosave = options.autosave;
    if (!autosave) return;
    const settled = debouncedQuery(this.revision, {
      delayMs: options.delayMs ?? DEFAULT_SAVE_DELAY_MS,
    });
    effect(() => {
      const settledRevision = settled();
      if (settledRevision > 0 && untracked(this.dirty) && autosave()) {
        untracked(
          () => void this.flush().catch((err: unknown) => console.error(err)),
        );
      }
    });
  }

  readonly edited = (): void => {
    this.revision.update((n) => n + 1);
    if (this.stateSignal() === SaveState.SAVED) {
      this.stateSignal.set(SaveState.IDLE);
    }
  };

  readonly flush = (): Promise<boolean> => this.enqueue();

  readonly retry = (): Promise<boolean> => this.enqueue();

  /** Drops unsaved edits once any save in flight has settled, so its new version is kept and the next save does not conflict. */
  readonly discard = (): Promise<void> => {
    const run = this.queue.then(() => {
      this.revision.set(this.savedRevision());
      if (this.stateSignal() !== SaveState.STALE) {
        this.errorSignal.set(undefined);
        this.stateSignal.set(SaveState.IDLE);
      }
    });
    this.queue = run;
    return run;
  };

  readonly reset = (version: number): void => {
    this.epoch += 1;
    this.savedVersion.set(version);
    this.revision.set(0);
    this.savedRevision.set(0);
    this.errorSignal.set(undefined);
    this.stateSignal.set(SaveState.IDLE);
  };

  private enqueue(): Promise<boolean> {
    const run = this.queue.then(() => this.write());
    this.queue = run;
    return run;
  }

  private readonly write = async (): Promise<boolean> => {
    if (this.stateSignal() === SaveState.STALE) return false;
    const revisionAtStart = this.revision();
    if (revisionAtStart === this.savedRevision()) return true;
    const runEpoch = this.epoch;
    const version = this.savedVersion();
    const snapshot = this.options.read();
    this.stateSignal.set(SaveState.SAVING);
    try {
      const result = await this.options.save(snapshot, version);
      if (this.epoch !== runEpoch) return false;
      this.savedVersion.set(result.version);
      this.savedRevision.set(revisionAtStart);
      this.errorSignal.set(undefined);
      this.stateSignal.set(this.dirty() ? SaveState.IDLE : SaveState.SAVED);
      return true;
    } catch (error) {
      if (this.epoch !== runEpoch) return false;
      this.errorSignal.set(error);
      this.stateSignal.set(
        this.isConflict(error) ? SaveState.STALE : SaveState.FAILED,
      );
      return false;
    }
  };
}

/**
 * The save machinery behind an editor or settings form: tracks edits against a version, runs saves one at a
 * time in order, keeps a failed save retryable and treats a conflict as stale until `reset`. Autosave, when an
 * `autosave` signal is given, saves after a pause in edits (`delayMs`, default 1000 ms) and holds edits while the
 * signal is off. Needs an injection context only for autosave (e.g. a field initializer).
 */
export function saveQueue<T>(options: SaveQueueOptions<T>): SaveQueue {
  return new SaveQueueStore(options);
}
