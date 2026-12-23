import { Component, EventEmitter, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { DSW_LIST } from "../../../shared/dsw/list/list.component";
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

@Component({
  imports: [DSW_LIST, ChangedFileRowComponent],
  template: `
    <dsw-list size="sm">
      <app-changed-file-row
        [file]="file()"
        [selected]="selected()"
        [viewed]="viewed()"
        [threadCount]="threadCount()"
        [showDir]="showDir()"
        [generated]="generated()"
        [tabIndex]="tabIndex()"
        (activated)="activated.emit()"
      />
    </dsw-list>
  `,
})
class RowHost {
  readonly file = input.required<FileChangeDisplay>();
  readonly selected = input(false);
  readonly viewed = input(false);
  readonly threadCount = input(0);
  readonly showDir = input(false);
  readonly generated = input<boolean>();
  readonly tabIndex = input(0);
  readonly activated = new EventEmitter<void>();
}

export interface ChangedFileRowHarness {
  readonly fixture: ComponentFixture<RowHost>;
  readonly host: HTMLElement;
  activatedCount(): number;
  kindIconLabel(): string | null;
  nameText(): string;
  dirText(): string;
  titleText(): string | null;
  threadBadge(): HTMLElement | null;
  viewedMark(): Element | null;
  setInput(name: string, value: unknown): void;
}

export function createChangedFileRow(
  options: ChangedFileRowOptions,
): ChangedFileRowHarness {
  const fixture = TestBed.createComponent(RowHost);
  const ref = fixture.componentRef;
  ref.setInput("file", options.file);
  if (options.selected !== undefined)
    ref.setInput("selected", options.selected);
  if (options.viewed !== undefined) ref.setInput("viewed", options.viewed);
  if (options.threadCount !== undefined) {
    ref.setInput("threadCount", options.threadCount);
  }
  if (options.generated !== undefined) {
    ref.setInput("generated", options.generated);
  }
  if (options.tabIndex !== undefined)
    ref.setInput("tabIndex", options.tabIndex);

  let activated = 0;
  fixture.componentInstance.activated.subscribe(() => {
    activated += 1;
  });
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const row = root.querySelector<HTMLElement>("app-changed-file-row");
  if (row === null) throw new Error("no row");
  const textOf = (sel: string): string =>
    row.querySelector(sel)?.textContent?.trim() ?? "";

  return {
    fixture,
    host: row,
    activatedCount: () => activated,
    kindIconLabel: () =>
      row.querySelector("svg.kind-icon")?.getAttribute("aria-label") ?? null,
    nameText: () => textOf(".name"),
    dirText: () => textOf(".dir"),
    titleText: () =>
      row.querySelector(".file-label")?.getAttribute("title") ?? null,
    threadBadge: () => row.querySelector(".thread-badge"),
    viewedMark: () => row.querySelector(".viewed-mark"),
    setInput(name: string, value: unknown) {
      fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
    },
  };
}
