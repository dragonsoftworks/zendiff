import { renderMarkdown } from "../../../shared/ui/markdown/markdown.testing";
import { adoMentionExtension } from "./ado-mention";

describe("adoMentionExtension", () => {
  it("resolves mentions case-insensitively and escapes names", async () => {
    const upper = "ABCDEF01-2345-6789-ABCD-EF0123456789";
    const el = await renderMarkdown(`Ping @<${upper}> please`, [
      adoMentionExtension({ [upper.toLowerCase()]: "Ann <Lee>" }),
    ]);
    expect(el.textContent).toContain("Ping @Ann <Lee> please");
    expect(el.querySelector("lee")).toBeNull();
  });

  it("keeps unresolved mentions as raw text", async () => {
    const letterId = "abcdef01-2345-6789-abcd-ef0123456789";
    const digitId = "12345678-1234-1234-1234-123456789abc";
    const el = await renderMarkdown(
      `Unknown @<${letterId}> and @<${digitId}>`,
      [adoMentionExtension({})],
    );
    expect(el.textContent).toContain(`@<${letterId}>`);
    expect(el.textContent).toContain(`@<${digitId}>`);
  });
});
