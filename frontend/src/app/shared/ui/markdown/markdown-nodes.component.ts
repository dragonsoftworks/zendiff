import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { CodeBlockComponent } from "./code-block.component";
import { MarkdownTag } from "./markdown-render";
import type { MarkdownNode } from "./markdown-render";

@Component({
  selector: "app-markdown-nodes",
  imports: [CodeBlockComponent],
  template: `
    @for (node of nodes(); track $index) {
      @switch (node.tag) {
        @case (Tag.Text) {
          {{ node.text }}
        }
        @case (Tag.H1) {
          <h1><app-markdown-nodes [nodes]="node.children" /></h1>
        }
        @case (Tag.H2) {
          <h2><app-markdown-nodes [nodes]="node.children" /></h2>
        }
        @case (Tag.H3) {
          <h3><app-markdown-nodes [nodes]="node.children" /></h3>
        }
        @case (Tag.H4) {
          <h4><app-markdown-nodes [nodes]="node.children" /></h4>
        }
        @case (Tag.H5) {
          <h5><app-markdown-nodes [nodes]="node.children" /></h5>
        }
        @case (Tag.H6) {
          <h6><app-markdown-nodes [nodes]="node.children" /></h6>
        }
        @case (Tag.P) {
          <p><app-markdown-nodes [nodes]="node.children" /></p>
        }
        @case (Tag.Em) {
          <em><app-markdown-nodes [nodes]="node.children" /></em>
        }
        @case (Tag.Strong) {
          <strong><app-markdown-nodes [nodes]="node.children" /></strong>
        }
        @case (Tag.Del) {
          <del><app-markdown-nodes [nodes]="node.children" /></del>
        }
        @case (Tag.Code) {
          <code><app-markdown-nodes [nodes]="node.children" /></code>
        }
        @case (Tag.Pre) {
          <app-code-block [text]="plainText(node)">
            <pre><app-markdown-nodes [nodes]="node.children" /></pre>
          </app-code-block>
        }
        @case (Tag.Blockquote) {
          <blockquote>
            <app-markdown-nodes [nodes]="node.children" />
          </blockquote>
        }
        @case (Tag.Ul) {
          <ul>
            <app-markdown-nodes [nodes]="node.children" />
          </ul>
        }
        @case (Tag.Ol) {
          <ol [attr.start]="node.start ?? null">
            <app-markdown-nodes [nodes]="node.children" />
          </ol>
        }
        @case (Tag.Li) {
          <li><app-markdown-nodes [nodes]="node.children" /></li>
        }
        @case (Tag.Table) {
          <table>
            <app-markdown-nodes [nodes]="node.children" />
          </table>
        }
        @case (Tag.Thead) {
          <thead>
            <app-markdown-nodes [nodes]="node.children" />
          </thead>
        }
        @case (Tag.Tbody) {
          <tbody>
            <app-markdown-nodes [nodes]="node.children" />
          </tbody>
        }
        @case (Tag.Tfoot) {
          <tfoot>
            <app-markdown-nodes [nodes]="node.children" />
          </tfoot>
        }
        @case (Tag.Tr) {
          <tr>
            <app-markdown-nodes [nodes]="node.children" />
          </tr>
        }
        @case (Tag.Th) {
          <th [attr.align]="node.align ?? null">
            <app-markdown-nodes [nodes]="node.children" />
          </th>
        }
        @case (Tag.Td) {
          <td [attr.align]="node.align ?? null">
            <app-markdown-nodes [nodes]="node.children" />
          </td>
        }
        @case (Tag.A) {
          <a [href]="node.href ?? null" [attr.rel]="node.rel ?? null">
            <app-markdown-nodes [nodes]="node.children" />
          </a>
        }
        @case (Tag.Hr) {
          <hr />
        }
        @case (Tag.Br) {
          <br />
        }
        @case (Tag.Checkbox) {
          <input type="checkbox" disabled [checked]="node.checked ?? false" />
        }
      }
    }
  `,
  styleUrl: "./markdown-nodes.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkdownNodesComponent {
  readonly nodes = input.required<readonly MarkdownNode[]>();
  protected readonly Tag = MarkdownTag;

  protected plainText(node: MarkdownNode): string {
    return (
      (node.text ?? "") + node.children.map((c) => this.plainText(c)).join("")
    );
  }
}
