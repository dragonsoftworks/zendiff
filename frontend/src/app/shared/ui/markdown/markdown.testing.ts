import { TestBed } from "@angular/core/testing";
import { MarkdownComponent } from "./markdown.component";

/** Renders `app-markdown` with the given source and optional mentions map. */
export async function renderMarkdown(
  source: string,
  mentions?: Readonly<Record<string, string>>,
): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(MarkdownComponent);
  fixture.componentRef.setInput("source", source);
  if (mentions !== undefined) {
    fixture.componentRef.setInput("mentions", mentions);
  }
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}
