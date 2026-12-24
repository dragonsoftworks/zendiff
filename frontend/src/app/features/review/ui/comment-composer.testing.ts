import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { CommentComposerComponent } from "./comment-composer.component";

export interface ComposerHarness {
  readonly fixture: ComponentFixture<CommentComposerComponent>;
  readonly root: HTMLElement;
  readonly drafts: string[];
  readonly submissions: string[];
  readonly cancels: number[];
  textarea(): HTMLTextAreaElement;
  sendButton(): HTMLButtonElement;
  cancelButton(): HTMLButtonElement;
  type(text: string): void;
  press(init: KeyboardEventInit): KeyboardEvent;
}

function queryRequired<T extends Element>(
  root: HTMLElement,
  selector: string,
  type: new () => T,
): T {
  const el = root.querySelector(selector);
  if (!(el instanceof type)) throw new Error(`${selector} missing`);
  return el;
}

function applyInputs(
  fixture: ComponentFixture<CommentComposerComponent>,
  inputs: {
    draft?: string;
    offline?: boolean;
    sending?: boolean;
    autoFocus?: boolean;
  },
): void {
  if (inputs.draft !== undefined)
    fixture.componentRef.setInput("draft", inputs.draft);
  if (inputs.offline !== undefined)
    fixture.componentRef.setInput("offline", inputs.offline);
  if (inputs.sending !== undefined)
    fixture.componentRef.setInput("sending", inputs.sending);
  if (inputs.autoFocus !== undefined)
    fixture.componentRef.setInput("autoFocus", inputs.autoFocus);
}

export function createComposer(
  inputs: {
    draft?: string;
    offline?: boolean;
    sending?: boolean;
    autoFocus?: boolean;
  } = {},
): ComposerHarness {
  const fixture = TestBed.createComponent(CommentComposerComponent);
  applyInputs(fixture, inputs);
  const drafts: string[] = [];
  const submissions: string[] = [];
  const cancels: number[] = [];
  fixture.componentInstance.draftChange.subscribe((v) => drafts.push(v));
  fixture.componentInstance.submitted.subscribe((v) => submissions.push(v));
  fixture.componentInstance.cancelled.subscribe(() => cancels.push(1));
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const textarea = (): HTMLTextAreaElement =>
    queryRequired(root, "textarea", HTMLTextAreaElement);
  return {
    fixture,
    root,
    drafts,
    submissions,
    cancels,
    textarea,
    sendButton: () => queryRequired(root, ".send-btn", HTMLButtonElement),
    cancelButton: () => queryRequired(root, ".cancel-btn", HTMLButtonElement),
    type(text: string) {
      const el = textarea();
      el.value = text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      fixture.detectChanges();
    },
    press(init: KeyboardEventInit) {
      const event = new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        ...init,
      });
      textarea().dispatchEvent(event);
      fixture.detectChanges();
      return event;
    },
  };
}
