import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import type { ChangeKind, FileContentResponse } from "../data/review-ui.facade";
import { FilePlaceholderComponent } from "./file-placeholder.component";

export interface FilePlaceholderOptions {
  readonly content?: FileContentResponse;
  readonly changeKind?: ChangeKind;
  readonly loading?: boolean;
  readonly error?: string;
  readonly errorDetail?: string;
}

export interface FilePlaceholderHarness {
  readonly fixture: ComponentFixture<FilePlaceholderComponent>;
  loadAnywayCount(): number;
  retryCount(): number;
  section(): HTMLElement | null;
  titleText(): string;
  metaText(): string;
  detailText(): string;
  button(label: string): HTMLButtonElement | undefined;
  errorDetailPre(): HTMLElement | null;
}

export function createFilePlaceholder(
  options: FilePlaceholderOptions = {},
): FilePlaceholderHarness {
  const fixture = TestBed.createComponent(FilePlaceholderComponent);
  if (options.content !== undefined) {
    fixture.componentRef.setInput("content", options.content);
  }
  if (options.changeKind !== undefined) {
    fixture.componentRef.setInput("changeKind", options.changeKind);
  }
  if (options.loading !== undefined) {
    fixture.componentRef.setInput("loading", options.loading);
  }
  if (options.error !== undefined) {
    fixture.componentRef.setInput("error", options.error);
  }
  if (options.errorDetail !== undefined) {
    fixture.componentRef.setInput("errorDetail", options.errorDetail);
  }

  let loadAnyway = 0;
  let retry = 0;
  fixture.componentInstance.loadAnyway.subscribe(() => {
    loadAnyway += 1;
  });
  fixture.componentInstance.retry.subscribe(() => {
    retry += 1;
  });
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const textOf = (sel: string): string =>
    root.querySelector(sel)?.textContent?.trim().replace(/\s+/g, " ") ?? "";

  return {
    fixture,
    loadAnywayCount: () => loadAnyway,
    retryCount: () => retry,
    section: () => root.querySelector("section.placeholder"),
    titleText: () => textOf('[role="alert"]'),
    metaText: () => textOf(".meta"),
    detailText: () => textOf(".detail"),
    button: (label) =>
      Array.from(root.querySelectorAll("button")).find((b) =>
        b.textContent?.includes(label),
      ),
    errorDetailPre: () => root.querySelector("pre.detail-body"),
  };
}
