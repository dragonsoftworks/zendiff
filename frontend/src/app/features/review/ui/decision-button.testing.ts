import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { ReviewDecision } from "../data/review.facade";
import { DecisionButtonComponent } from "./decision-button.component";

export const ADO_DECISION_OPTIONS: readonly ReviewDecision[] = [
  ReviewDecision.APPROVE,
  ReviewDecision.APPROVE_WITH_SUGGESTIONS,
  ReviewDecision.WAIT,
  ReviewDecision.REJECT,
  ReviewDecision.RESET,
];

export interface DecisionButtonOptions {
  decision?: ReviewDecision | undefined;
  decisionOptions?: readonly ReviewDecision[];
  pending?: boolean;
  error?: string | undefined;
  disabled?: boolean;
}

export interface DecisionButtonHarness {
  readonly fixture: ComponentFixture<DecisionButtonComponent>;
  readonly root: HTMLElement;
  readonly decisions: ReviewDecision[];
  readonly retries: number[];
  mainButton(): HTMLButtonElement | null;
  toggleButton(): HTMLButtonElement | null;
  menuItems(): HTMLButtonElement[];
  openMenu(): void;
  setInputs(updates: Partial<DecisionButtonOptions>): void;
}

function applyDecisionInputs(
  fixture: ComponentFixture<DecisionButtonComponent>,
  options: DecisionButtonOptions,
): void {
  const ref = fixture.componentRef;
  if (options.decisionOptions !== undefined) {
    ref.setInput("decisionOptions", options.decisionOptions);
  }
  if ("decision" in options) {
    ref.setInput("decision", options.decision);
  }
  if (options.pending !== undefined) {
    ref.setInput("pending", options.pending);
  }
  if ("error" in options) {
    ref.setInput("error", options.error);
  }
  if (options.disabled !== undefined) {
    ref.setInput("disabled", options.disabled);
  }
}

export function createDecisionButton(
  options: DecisionButtonOptions = {},
): DecisionButtonHarness {
  TestBed.configureTestingModule({});
  const fixture = TestBed.createComponent(DecisionButtonComponent);
  applyDecisionInputs(fixture, {
    decisionOptions: options.decisionOptions ?? ADO_DECISION_OPTIONS,
    ...options,
  });

  const decisions: ReviewDecision[] = [];
  const retries: number[] = [];
  fixture.componentInstance.decide.subscribe((d) => decisions.push(d));
  fixture.componentInstance.retry.subscribe(() => retries.push(1));
  fixture.detectChanges();

  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    decisions,
    retries,
    mainButton: () => root.querySelector<HTMLButtonElement>(".decision-main"),
    toggleButton: () =>
      root.querySelector<HTMLButtonElement>(".decision-toggle"),
    menuItems: () =>
      Array.from(
        document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
      ),
    openMenu() {
      root.querySelector<HTMLButtonElement>(".decision-toggle")?.click();
      fixture.detectChanges();
    },
    setInputs(updates: Partial<DecisionButtonOptions>) {
      applyDecisionInputs(fixture, updates);
      fixture.detectChanges();
    },
  };
}
