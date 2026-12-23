// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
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

/** Marks the breadcrumb content of a dsw-page: `<nav dswPageCrumbs>…</nav>`. */
@Directive({ selector: "[dswPageCrumbs]" })
export class PageCrumbsDirective {}

/**
 * The page frame: one column `--dsw-page-width` wide, an optional crumbs row, the title, an optional subtitle and the
 * content.
 *
 *     <dsw-page [heading]="book.title" [subheading]="book.author" [loading]="!book">
 *       <nav dswPageCrumbs>…</nav>
 *       …content…
 *     </dsw-page>
 *
 * While `loading`, each row keeps its box and shows a skeleton bar in it, and the content gives way to the document
 * skeleton's text lines, so the title holds its y when the page arrives. Nothing else: no sidebars or grids.
 */
@Component({
  selector: "dsw-page",
  imports: [DocumentSkeletonComponent],
  template: `
    <div class="column">
      @if (crumbs()) {
        <div class="crumbs" [class.dsw-skeleton]="loading()">
          @if (loading()) {
            <div class="dsw-bar crumb-bar" aria-hidden="true"></div>
          } @else {
            <ng-content select="[dswPageCrumbs]" />
          }
        </div>
      }
      @if (loading()) {
        <div class="title dsw-skeleton">
          <div class="dsw-block title-block" aria-hidden="true"></div>
        </div>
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
        <h1 class="title">{{ heading() }}</h1>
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
  /** Shows the frame with skeletons in place of crumbs, title, subtitle and content. */
  readonly loading = input(false, { transform: booleanAttribute });
  /** How many text lines the loading content draws. */
  readonly lines = input(6, { transform: numberAttribute });

  protected readonly crumbs = contentChild(PageCrumbsDirective);
}
