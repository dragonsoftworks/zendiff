import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import type { FileChangeDisplay } from "./file-display";
import { ChangedFileRowComponent } from "./changed-file-row.component";

export interface ChangedFileRowOptions {
  readonly file: FileChangeDisplay;
  readonly selected?: boolean;
  readonly viewed?: boolean;
  readonly threadCount?: number;
  readonly generated?: boolean;
  readonly tabIndex?: number;
}

export interface ChangedFileRowHarness {
  readonly fixture: ComponentFixture<ChangedFileRowComponent>;
  readonly host: HTMLElement;
  activatedCount(): number;
  kindIconLabel(): string | null;
  nameText(): string;
  dirText(): string;
  renameText(): string | null;
  threadBadge(): HTMLElement | null;
  viewedMark(): Element | null;
}

export function createChangedFileRow(
  options: ChangedFileRowOptions,
): ChangedFileRowHarness {
  const fixture = TestBed.createComponent(ChangedFileRowComponent);
  fixture.componentRef.setInput("file", options.file);
  if (options.selected !== undefined) {
    fixture.componentRef.setInput("selected", options.selected);
  }
  if (options.viewed !== undefined) {
    fixture.componentRef.setInput("viewed", options.viewed);
  }
  if (options.threadCount !== undefined) {
    fixture.componentRef.setInput("threadCount", options.threadCount);
  }
  if (options.generated !== undefined) {
    fixture.componentRef.setInput("generated", options.generated);
  }
  if (options.tabIndex !== undefined) {
    fixture.componentRef.setInput("tabIndex", options.tabIndex);
  }

  let activated = 0;
  fixture.componentInstance.activated.subscribe(() => {
    activated += 1;
  });
  fixture.detectChanges();

  const host = fixture.nativeElement as HTMLElement;
  const textOf = (sel: string): string =>
    host.querySelector(sel)?.textContent?.trim() ?? "";

  return {
    fixture,
    host,
    activatedCount: () => activated,
    kindIconLabel: () =>
      host.querySelector("svg.kind-icon")?.getAttribute("aria-label") ?? null,
    nameText: () => textOf(".name"),
    dirText: () => textOf(".dir"),
    renameText: () =>
      host
        .querySelector(".rename-line")
        ?.textContent?.trim()
        .replace(/\s+/g, " ") ?? null,
    threadBadge: () => host.querySelector(".thread-badge"),
    viewedMark: () => host.querySelector(".viewed-mark"),
  };
}
