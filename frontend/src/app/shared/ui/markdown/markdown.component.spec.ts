import type { MarkdownInlineExtension } from "./markdown-render";
import { fragmentNodes, MarkdownTag } from "./markdown-render";
import { renderMarkdown } from "./markdown.testing";

describe("MarkdownComponent XSS sanitization", () => {
  it("strips script tags and their contents", async () => {
    const el = await renderMarkdown("before <script>alert(1)</script> after");
    expect(el.querySelector("script")).toBeNull();
    expect(el.textContent).not.toContain("alert(1)");
    expect(el.textContent).toContain("before");
    expect(el.textContent).toContain("after");
  });

  it("strips inline event handlers, style tags, and iframes", async () => {
    const el = await renderMarkdown(
      '<p onclick="alert(1)" style="color:red">hi</p><style>body{display:none}</style><iframe src="https://evil.test"></iframe>',
    );
    const p = el.querySelector("p");
    expect(p?.textContent?.trim()).toBe("hi");
    expect(p?.hasAttribute("onclick")).toBe(false);
    expect(p?.hasAttribute("style")).toBe(false);
    expect(el.querySelector("style")).toBeNull();
    expect(el.querySelector("iframe")).toBeNull();
  });

  it("strips javascript:, data:, and mailto: links to plain text", async () => {
    const el = await renderMarkdown(
      '[js](javascript:alert(1)) <a href="javascript:alert(2)">raw</a> [d](data:text/html,<script>alert(3)</script>) [m](mailto:a@example.com)',
    );
    expect(el.querySelector("a")).toBeNull();
    expect(el.querySelector("script")).toBeNull();
    expect(el.textContent).toContain("js");
    expect(el.textContent).toContain("raw");
    expect(el.textContent).toContain("d");
    expect(el.textContent).toContain("m");
  });

  it("strips svg payloads completely", async () => {
    const el = await renderMarkdown(
      '<svg onload="alert(1)"><script>alert(2)</script><desc>hidden</desc></svg>safe',
    );
    expect(el.querySelector("svg")).toBeNull();
    expect(el.querySelector("script")).toBeNull();
    expect(el.textContent).not.toContain("alert");
    expect(el.textContent).not.toContain("hidden");
    expect(el.textContent).toContain("safe");
  });

  it("strips svg wrapping an img without keeping img or onerror", async () => {
    const el = await renderMarkdown(
      '<svg onload="alert(1)"><img src="x" alt="out" onerror="alert(2)"></svg>ok',
    );
    expect(el.querySelector("svg")).toBeNull();
    expect(el.querySelector("img")).toBeNull();
    expect(el.textContent).not.toContain("alert");
    expect(el.textContent).toContain("ok");
  });

  it("replaces raw HTML img with escaped alt text and drops onerror", async () => {
    const el = await renderMarkdown(
      '<img src="x" alt="Diagram" onerror="alert(1)"><img src="y" alt="<script>alert(2)</script>" onerror="alert(3)">',
    );
    expect(el.querySelector("img")).toBeNull();
    expect(el.querySelector("script")).toBeNull();
    expect(el.textContent).toContain("Diagram");
    expect(el.textContent).toContain("<script>alert(2)</script>");
    expect(el.textContent).not.toContain("onerror");
  });
});

describe("MarkdownComponent links and inputs", () => {
  it("drops non-checkbox or enabled input elements", async () => {
    const el = await renderMarkdown(
      '<input type="text" value="nope"><input type="checkbox">',
    );
    expect(el.querySelector("input")).toBeNull();
  });

  it("keeps http(s) links as plain anchors with rel and without target", async () => {
    const el = await renderMarkdown(
      '[docs](https://example.com/a) <a href="http://example.org/b" target="_blank" onclick="alert(1)">raw</a>',
    );
    const links = Array.from(el.querySelectorAll("a"));
    expect(links.length).toBe(2);
    expect(links[0]?.getAttribute("href")).toBe("https://example.com/a");
    expect(links[0]?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(links[0]?.hasAttribute("target")).toBe(false);
    expect(links[1]?.getAttribute("href")).toBe("http://example.org/b");
    expect(links[1]?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(links[1]?.hasAttribute("target")).toBe(false);
    expect(links[1]?.hasAttribute("onclick")).toBe(false);
  });
});

describe("MarkdownComponent GFM", () => {
  it("renders markdown images as alt text only", async () => {
    const el = await renderMarkdown(
      "See ![build graph](https://example.com/graph.png) for details.",
    );
    expect(el.querySelector("img")).toBeNull();
    expect(el.textContent).toContain("See build graph for details.");
  });

  it("renders GFM tables with alignment", async () => {
    const el = await renderMarkdown(
      "| Name | Count |\n| :--- | ---: |\n| Alpha | 3 |",
    );
    const headers = Array.from(el.querySelectorAll("thead th"));
    expect(headers.map((h) => h.textContent?.trim())).toEqual([
      "Name",
      "Count",
    ]);
    expect(headers[0]?.classList.contains("align-end")).toBe(false);
    expect(headers[1]?.classList.contains("align-end")).toBe(true);
    const cells = Array.from(el.querySelectorAll("tbody td"));
    expect(cells.map((c) => c.textContent?.trim())).toEqual(["Alpha", "3"]);
    expect(cells[1]?.classList.contains("align-end")).toBe(true);
  });

  it("renders GFM task lists as disabled checkboxes", async () => {
    const el = await renderMarkdown("- [x] Done\n- [ ] Pending");
    const boxes = Array.from(
      el.querySelectorAll('input[type="checkbox"]'),
      (node) => {
        if (!(node instanceof HTMLInputElement)) {
          throw new TypeError("checkbox is not an input");
        }
        return node;
      },
    );
    expect(boxes.length).toBe(2);
    expect(boxes[0]?.disabled).toBe(true);
    expect(boxes[0]?.checked).toBe(true);
    expect(boxes[1]?.disabled).toBe(true);
    expect(boxes[1]?.checked).toBe(false);
    expect(el.textContent).toContain("Done");
    expect(el.textContent).toContain("Pending");
  });

  it("copies a code block with its button and announces it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const el = await renderMarkdown("```\nconst a = 1;\n```");
    const button = el.querySelector<HTMLButtonElement>(
      "dsw-copy-button button",
    );
    const labelId = button?.getAttribute("aria-labelledby") ?? "";
    expect(labelId).not.toBe("");
    const label = el.querySelector(`[id="${labelId}"]`);
    expect(label?.textContent?.trim()).toBe("Copy code");
    button?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith("const a = 1;");
    vi.unstubAllGlobals();
  });
});

describe("MarkdownComponent code fences", () => {
  it("renders fenced code blocks without executing markup or mentions", async () => {
    const id = "abcdef01-2345-6789-abcd-ef0123456789";
    const el = await renderMarkdown(
      `\`\`\`ts\nconst s = "@<${id}> <b>hi</b>";\n\`\`\``,
      [
        {
          name: "mention",
          trigger: "@<",
          pattern: /^@<([\w-]+)>/,
          render: () => "@Ann",
        },
      ],
    );
    const code = el.querySelector("pre code");
    expect(code?.textContent).toContain(`@<${id}> <b>hi</b>`);
    expect(code?.querySelector("b")).toBeNull();
  });
});

describe("MarkdownComponent code block spacing", () => {
  it("drops the fence's closing newline so no empty line renders below the code", async () => {
    const el = await renderMarkdown("```\nconst a = 1;\n```");
    const pre = el.querySelector("pre");
    expect(pre?.textContent?.trim()).toBe("const a = 1;");
    expect(pre?.textContent?.endsWith("\n")).toBe(false);
    expect(pre?.querySelector("code")?.textContent).not.toMatch(/\n\s*$/);
  });
});

describe("MarkdownComponent inline extensions", () => {
  const extension: MarkdownInlineExtension = {
    name: "tag",
    trigger: "#{",
    pattern: /^#\{(\w+)\}/,
    render: (match) => `<${match[1]}>`,
  };

  it("renders extension output as escaped text", async () => {
    const el = await renderMarkdown("see #{abc} now", [extension]);
    expect(el.textContent).toContain("see <abc> now");
    expect(el.querySelector("abc")).toBeNull();
  });

  it("leaves the syntax as plain text without the extension", async () => {
    const el = await renderMarkdown("see #{abc} now");
    expect(el.textContent).toContain("see #{abc} now");
  });
});

describe("fragmentNodes", () => {
  it("shows the source as plain text when DOMPurify could not parse it", () => {
    const source = "<b>not parsed</b> **text**";
    expect(fragmentNodes(null, source)).toEqual([
      {
        tag: MarkdownTag.P,
        children: [{ tag: MarkdownTag.Text, text: source, children: [] }],
      },
    ]);
  });

  it("converts a parsed fragment", () => {
    const fragment = document.createDocumentFragment();
    fragment.append("hello");
    expect(fragmentNodes(fragment, "hello")).toEqual([
      { tag: MarkdownTag.Text, text: "hello", children: [] },
    ]);
  });
});

describe("MarkdownComponent inline text", () => {
  it("adds no space inside or around a link and inline code", async () => {
    const el = await renderMarkdown(
      "see ([HRB-1](https://example.test/1)) and `a`: done",
    );
    expect(el.querySelector("a")?.textContent).toBe("HRB-1");
    expect(el.querySelector("code")?.textContent).toBe("a");
    expect(el.querySelector("p")?.textContent).toBe("see (HRB-1) and a: done");
  });
});
