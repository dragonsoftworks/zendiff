// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  contentChild,
  Directive,
  input,
  numberAttribute,
} from "@angular/core";
import { DocumentSkeletonComponent } from "../document-skeleton/document-skeleton.component";
import { SplitDirective } from "../layout/layout";
import { RevealDirective } from "../reveal/reveal";

/** How wide the column of a dsw-page gets. */
export enum DswPageWidth {
  /** The reading width, `--dsw-page-width`. */
  Text = "text",
  /** All the room of the main region: a page of a table. */
  Wide = "wide",
}

/** Marks the breadcrumb content of a dsw-page: `<nav dswPageCrumbs>…</nav>`. */
@Directive({ selector: "[dswPageCrumbs]" })
export class PageCrumbsDirective {}

/** Marks the actions of a dsw-page, in the row of its title: `<div dswPageActions dswCluster gap="label">…</div>`. */
@Directive({ selector: "[dswPageActions]" })
export class PageActionsDirective {}

/**
 * The page frame: one column `--dsw-page-width` wide, or all the room with `width="wide"`, for a table; an optional crumbs
 * row, the title with optional actions at its end (under it where the page is narrow), an optional subtitle and the
 * content.
 *
 *     <dsw-page [heading]="book()?.title ?? ''" [subheading]="book()?.author ?? '…'" [loading]="!book()">
 *       <nav dswPageCrumbs>…</nav>
 *       <div dswPageActions dswCluster gap="label"><button type="button" dswButton>Edit</button></div>
 *       …content…
 *     </dsw-page>
 *
 * While `loading`, each row keeps its box and shows a skeleton bar in it, and the content gives way to the document
 * skeleton's text lines, so the title holds its y when the page arrives; the actions keep their room, unseen. Nothing else: no sidebars or grids.
 */
@Component({
  selector: "dsw-page",
  imports: [DocumentSkeletonComponent, RevealDirective, SplitDirective],
  template: `
    <div class="column" [class.is-wide]="width() === 'wide'">
      @if (crumbs()) {
        <div class="crumbs" [class.dsw-skeleton]="loading()">
          @if (loading()) {
            <div class="dsw-bar crumb-bar" aria-hidden="true"></div>
          } @else {
            <ng-content select="[dswPageCrumbs]" />
          }
        </div>
      }
      <div class="head" dswSplit>
        @if (loading()) {
          <div class="title dsw-skeleton">
            <div class="dsw-block title-block" aria-hidden="true"></div>
          </div>
        } @else {
          <h1 class="title">{{ heading() }}</h1>
        }
        @if (actions()) {
          <div dswReveal [shown]="!loading()">
            <ng-content select="[dswPageActions]" />
          </div>
        }
      </div>
      @if (loading()) {
        @if (subheading()) {
          <div class="subtitle dsw-skeleton">
            <div class="dsw-bar subtitle-bar" aria-hidden="true"></div>
          </div>
        }
        <dsw-document-skeleton
          class="content"
          [heading]="false"
          [lines]="lines()"
          shortLast
        />
      } @else {
        @if (subheading(); as text) {
          <p class="subtitle">{{ text }}</p>
        }
        <div class="content"><ng-content /></div>
      }
    </div>
  `,
  styleUrl: "./page.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageComponent {
  /** The page title; the one h1 on the page. */
  readonly heading = input("");
  /** A line under the title; while loading, any non-empty value keeps its row. */
  readonly subheading = input<string>();
  /** `text` (default) caps the column at `--dsw-page-width`; `wide` takes all the room, for a table. */
  readonly width = input<`${DswPageWidth}`>(DswPageWidth.Text);
  /** Shows the frame with skeletons in place of crumbs, title, subtitle and content. */
  readonly loading = input(false, { transform: booleanAttribute });
  /** How many text lines the loading content draws. */
  readonly lines = input(6, { transform: numberAttribute });

  protected readonly crumbs = contentChild(PageCrumbsDirective);
  protected readonly actions = contentChild(PageActionsDirective);
}

export const DSW_PAGE = [
  PageComponent,
  PageCrumbsDirective,
  PageActionsDirective,
] as const;
