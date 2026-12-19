import { ChangeDetectionStrategy, Component } from "@angular/core";
import { DiffEditorComponent } from "../../../shared/ui/diff-editor/diff-editor.component";
import { MODIFIED, ORIGINAL } from "../data/diff-demo.fixture";

@Component({
  selector: "app-diff-demo-page",
  imports: [DiffEditorComponent],
  template: `
    <h1 i18n="@@review.diffDemo.title">Diff demo</h1>
    <app-diff-editor
      [original]="demo.original"
      [modified]="demo.modified"
      [language]="'java'"
      [sideBySide]="true"
    />
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 16px;
      min-height: 0;
      padding: 24px;
    }
    app-diff-editor {
      flex: 1;
      min-height: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiffDemoPage {
  protected readonly demo = { original: ORIGINAL, modified: MODIFIED };
}
