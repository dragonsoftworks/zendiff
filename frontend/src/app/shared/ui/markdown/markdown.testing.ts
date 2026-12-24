import { host } from "../../util/dom.testing";
import { TestBed } from "@angular/core/testing";
import { MarkdownComponent } from "./markdown.component";
import type { MarkdownInlineExtension } from "./markdown-render";

/** Renders `app-markdown` with the given source and optional inline extensions. */
export async function renderMarkdown(
  source: string,
  extensions?: readonly MarkdownInlineExtension[],
): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(MarkdownComponent);
  fixture.componentRef.setInput("source", source);
  if (extensions !== undefined) {
    fixture.componentRef.setInput("extensions", extensions);
  }
  await fixture.whenStable();
  return host(fixture);
}
