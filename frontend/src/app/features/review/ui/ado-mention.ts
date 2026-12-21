import type { MarkdownInlineExtension } from "../../../shared/ui/markdown/markdown-render";

const ADO_MENTION_RE =
  /^@<([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})>/;

/**
 * Azure DevOps mention syntax `@<identity-guid>` as a markdown extension.
 * `names` maps lower-case identity ids to display names; a mention without a
 * name stays raw text.
 */
export function adoMentionExtension(
  names: Readonly<Record<string, string>> | undefined,
): MarkdownInlineExtension {
  return {
    name: "adoMention",
    trigger: "@<",
    pattern: ADO_MENTION_RE,
    render(match): string {
      const id = (match[1] ?? "").toLowerCase();
      const name = names && Object.hasOwn(names, id) ? names[id] : undefined;
      return name ? `@${name}` : match[0];
    },
  };
}
