import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import type { ThreadScope, ThreadScopeCounts } from "../data/review-ui.facade";
import { ThreadScopeFilterComponent } from "./thread-scope-filter.component";

export interface ScopeFilterHarness {
  readonly fixture: ComponentFixture<ThreadScopeFilterComponent>;
  readonly changes: ThreadScope[];
  buttons(): HTMLButtonElement[];
}

export function createScopeFilter(
  scope: ThreadScope,
  counts: ThreadScopeCounts,
): ScopeFilterHarness {
  const fixture = TestBed.createComponent(ThreadScopeFilterComponent);
  fixture.componentRef.setInput("scope", scope);
  fixture.componentRef.setInput("counts", counts);
  const changes: ThreadScope[] = [];
  fixture.componentInstance.scopeChange.subscribe((next) => changes.push(next));
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  return {
    fixture,
    changes,
    buttons: () => Array.from(root.querySelectorAll("button")),
  };
}
