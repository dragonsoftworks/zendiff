import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import type { FileChangeDisplay } from "./file-display";
import { FileHeaderBarComponent } from "./file-header-bar.component";

export interface FileHeaderBarOptions {
  readonly file: FileChangeDisplay;
  readonly stats?: { added: number; removed: number };
  readonly viewed?: boolean;
  readonly canPrevious?: boolean;
  readonly canNext?: boolean;
}

export interface FileHeaderBarHarness {
  readonly fixture: ComponentFixture<FileHeaderBarComponent>;
  readonly viewedChanges: boolean[];
  previousCount(): number;
  nextCount(): number;
  pathText(): string;
  dirText(): string;
  nameText(): string;
  badgeText(): string | null;
  statsText(): string[];
  statsLabel(): string | null;
  viewedInput(): HTMLInputElement | null;
  navButtons(): HTMLButtonElement[];
}

export function createFileHeaderBar(
  options: FileHeaderBarOptions,
): FileHeaderBarHarness {
  const fixture = TestBed.createComponent(FileHeaderBarComponent);
  fixture.componentRef.setInput("file", options.file);
  if (options.stats !== undefined) {
    fixture.componentRef.setInput("stats", options.stats);
  }
  if (options.viewed !== undefined) {
    fixture.componentRef.setInput("viewed", options.viewed);
  }
  if (options.canPrevious !== undefined) {
    fixture.componentRef.setInput("canPrevious", options.canPrevious);
  }
  if (options.canNext !== undefined) {
    fixture.componentRef.setInput("canNext", options.canNext);
  }

  const viewedChanges: boolean[] = [];
  let prev = 0;
  let next = 0;
  fixture.componentInstance.viewedChange.subscribe((v) =>
    viewedChanges.push(v),
  );
  fixture.componentInstance.previous.subscribe(() => {
    prev += 1;
  });
  fixture.componentInstance.next.subscribe(() => {
    next += 1;
  });
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const textOf = (sel: string): string =>
    root.querySelector(sel)?.textContent?.trim() ?? "";

  return {
    fixture,
    viewedChanges,
    previousCount: () => prev,
    nextCount: () => next,
    pathText: () => textOf(".file-path").replace(/\s+/g, " "),
    dirText: () => textOf(".dir"),
    nameText: () => textOf(".name"),
    badgeText: () =>
      root.querySelector(".kind-badge")?.textContent?.trim() ?? null,
    statsText: () =>
      Array.from(root.querySelectorAll(".stat-add, .stat-remove")).map(
        (el) => el.textContent?.trim() ?? "",
      ),
    statsLabel: () =>
      root.querySelector(".line-stats")?.getAttribute("aria-label") ?? null,
    viewedInput: () => root.querySelector('input[type="checkbox"]'),
    navButtons: () => Array.from(root.querySelectorAll("button.nav-btn")),
  };
}
