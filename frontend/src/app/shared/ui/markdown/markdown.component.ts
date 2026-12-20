import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { MarkdownNodesComponent } from "./markdown-nodes.component";
import { renderMarkdownNodes } from "./markdown-render";

/** Renders untrusted markdown (GFM) after strict DOMPurify sanitization. */
@Component({
  selector: "app-markdown",
  imports: [MarkdownNodesComponent],
  template: `<app-markdown-nodes [nodes]="nodes()" />`,
  styles: `
    :host {
      display: block;
      font-size: 13px;
      line-height: 1.5;
      color: var(--mat-sys-on-surface);
      overflow-wrap: break-word;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkdownComponent {
  readonly source = input.required<string>();
  readonly mentions = input<Readonly<Record<string, string>>>();
  protected readonly nodes = computed(() =>
    renderMarkdownNodes(this.source(), this.mentions()),
  );
}
