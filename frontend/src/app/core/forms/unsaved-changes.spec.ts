import { DestroyRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ActivatedRouteSnapshot, type CanDeactivateFn } from "@angular/router";
import type { RouterStateSnapshot } from "@angular/router";
import {
  UNSAVED_CHANGES_CONFIRM,
  UnsavedChanges,
  unsavedChangesGuard,
} from "./unsaved-changes";

class FakeDestroyRef extends DestroyRef {
  readonly #callbacks: (() => void)[] = [];
  #destroyed = false;

  get destroyed(): boolean {
    return this.#destroyed;
  }

  onDestroy(callback: () => void): () => void {
    this.#callbacks.push(callback);
    return () => {
      const index = this.#callbacks.indexOf(callback);
      if (index !== -1) this.#callbacks.splice(index, 1);
    };
  }

  destroy(): void {
    this.#destroyed = true;
    for (const callback of [...this.#callbacks]) callback();
  }
}

function makeDestroyRef(): { ref: DestroyRef; destroy: () => void } {
  const ref = new FakeDestroyRef();
  return { ref, destroy: () => ref.destroy() };
}

function routerState(): RouterStateSnapshot {
  return {
    root: new ActivatedRouteSnapshot(),
    url: "",
    toString: () => "",
  };
}

function runGuard(guard: CanDeactivateFn<unknown>): unknown {
  const state = routerState();
  return TestBed.runInInjectionContext(() =>
    guard({}, new ActivatedRouteSnapshot(), state, state),
  );
}

describe("UnsavedChanges and unsavedChangesGuard", () => {
  it("tracks dirty state across sources and unregisters on destroy", () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(UnsavedChanges);
    const first = makeDestroyRef();
    let dirty = false;

    service.track(() => dirty, first.ref);
    expect(service.hasUnsavedChanges()).toBe(false);
    expect(service.dirty()).toBe(false);

    dirty = true;
    expect(service.hasUnsavedChanges()).toBe(true);

    first.destroy();
    expect(service.hasUnsavedChanges()).toBe(false);
  });

  it("blocks tab close via beforeunload only when dirty", () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(UnsavedChanges);
    const source = makeDestroyRef();
    let dirty = false;
    service.track(() => dirty, source.ref);

    const cleanEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);

    dirty = true;
    const dirtyEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);

    source.destroy();
  });

  it("allows navigation when clean and consults UNSAVED_CHANGES_CONFIRM when dirty", () => {
    const confirm = vi.fn(() => false);
    TestBed.configureTestingModule({
      providers: [{ provide: UNSAVED_CHANGES_CONFIRM, useValue: confirm }],
    });
    const service = TestBed.inject(UnsavedChanges);
    const source = makeDestroyRef();
    let dirty = false;
    service.track(() => dirty, source.ref);

    expect(runGuard(unsavedChangesGuard)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();

    dirty = true;
    expect(runGuard(unsavedChangesGuard)).toBe(false);
    expect(confirm).toHaveBeenCalledTimes(1);

    confirm.mockReturnValue(true);
    expect(runGuard(unsavedChangesGuard)).toBe(true);

    source.destroy();
  });
});
