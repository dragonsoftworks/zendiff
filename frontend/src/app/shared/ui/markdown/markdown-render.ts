import DOMPurify from "dompurify";
import { Marked } from "marked";
import type { TokenizerAndRendererExtension } from "marked";
import { safeHttpUrl } from "../../util/app-error";

export enum MarkdownTag {
  H1 = "h1",
  H2 = "h2",
  H3 = "h3",
  H4 = "h4",
  H5 = "h5",
  H6 = "h6",
  P = "p",
  Em = "em",
  Strong = "strong",
  Del = "del",
  Code = "code",
  Pre = "pre",
  Blockquote = "blockquote",
  Ul = "ul",
  Ol = "ol",
  Li = "li",
  Table = "table",
  Thead = "thead",
  Tbody = "tbody",
  Tfoot = "tfoot",
  Tr = "tr",
  Th = "th",
  Td = "td",
  A = "a",
  Hr = "hr",
  Br = "br",
  Checkbox = "checkbox",
  Text = "text",
}

const ALIGN_TAGS: Record<MarkdownTag, boolean> = {
  [MarkdownTag.H1]: false,
  [MarkdownTag.H2]: false,
  [MarkdownTag.H3]: false,
  [MarkdownTag.H4]: false,
  [MarkdownTag.H5]: false,
  [MarkdownTag.H6]: false,
  [MarkdownTag.P]: false,
  [MarkdownTag.Em]: false,
  [MarkdownTag.Strong]: false,
  [MarkdownTag.Del]: false,
  [MarkdownTag.Code]: false,
  [MarkdownTag.Pre]: false,
  [MarkdownTag.Blockquote]: false,
  [MarkdownTag.Ul]: false,
  [MarkdownTag.Ol]: false,
  [MarkdownTag.Li]: false,
  [MarkdownTag.Table]: false,
  [MarkdownTag.Thead]: false,
  [MarkdownTag.Tbody]: false,
  [MarkdownTag.Tfoot]: false,
  [MarkdownTag.Tr]: false,
  [MarkdownTag.Th]: true,
  [MarkdownTag.Td]: true,
  [MarkdownTag.A]: false,
  [MarkdownTag.Hr]: false,
  [MarkdownTag.Br]: false,
  [MarkdownTag.Checkbox]: false,
  [MarkdownTag.Text]: false,
};

export interface MarkdownNode {
  readonly tag: MarkdownTag;
  readonly text?: string;
  readonly language?: string;
  readonly href?: string;
  readonly rel?: string;
  readonly checked?: boolean;
  readonly align?: string;
  readonly start?: number;
  readonly children: readonly MarkdownNode[];
}

const ALLOWED_TAGS = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "em",
  "strong",
  "del",
  "code",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "a",
  "hr",
  "br",
  "input",
];

const ALLOWED_ATTR = [
  "href",
  "rel",
  "type",
  "checked",
  "disabled",
  "align",
  "start",
  "class",
];

const URI_SAFE_ATTR = ["align", "type", "start", "rel", "checked", "disabled"];

const FORBID_CONTENTS = [
  "script",
  "style",
  "svg",
  "math",
  "iframe",
  "object",
  "embed",
  "template",
  "noscript",
  "title",
  "textarea",
  "xmp",
];

const TAG_MAP: Readonly<Record<string, MarkdownTag>> = {
  H1: MarkdownTag.H1,
  H2: MarkdownTag.H2,
  H3: MarkdownTag.H3,
  H4: MarkdownTag.H4,
  H5: MarkdownTag.H5,
  H6: MarkdownTag.H6,
  P: MarkdownTag.P,
  EM: MarkdownTag.Em,
  STRONG: MarkdownTag.Strong,
  DEL: MarkdownTag.Del,
  CODE: MarkdownTag.Code,
  PRE: MarkdownTag.Pre,
  BLOCKQUOTE: MarkdownTag.Blockquote,
  UL: MarkdownTag.Ul,
  OL: MarkdownTag.Ol,
  LI: MarkdownTag.Li,
  TABLE: MarkdownTag.Table,
  THEAD: MarkdownTag.Thead,
  TBODY: MarkdownTag.Tbody,
  TFOOT: MarkdownTag.Tfoot,
  TR: MarkdownTag.Tr,
  TH: MarkdownTag.Th,
  TD: MarkdownTag.Td,
  A: MarkdownTag.A,
  HR: MarkdownTag.Hr,
  BR: MarkdownTag.Br,
};

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const ALIGN_VALUES = new Set(["left", "center", "right"]);

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

/**
 * Provider-agnostic inline syntax plugged into markdown rendering (for example
 * a mention format). The owner of the syntax supplies it through the
 * `extensions` input of `app-markdown`; shared code knows no provider format.
 */
export interface MarkdownInlineExtension {
  /** Unique token name. */
  readonly name: string;
  /** Literal text every match starts with; lets the parser find candidates fast. */
  readonly trigger: string;
  /** Must be anchored with `^`: it is tested against the source at a candidate position. */
  readonly pattern: RegExp;
  /** Plain text shown for a match; escaped by the renderer. Return the raw match to keep it as is. */
  readonly render: (match: RegExpExecArray) => string;
}

function createInlineExtension(
  ext: MarkdownInlineExtension,
): TokenizerAndRendererExtension {
  return {
    name: ext.name,
    level: "inline",
    start(src: string): number {
      return src.indexOf(ext.trigger);
    },
    tokenizer(src: string) {
      const match = ext.pattern.exec(src);
      return match ? { type: ext.name, raw: match[0], match } : undefined;
    },
    renderer(token): string {
      // The tokenizer re-matches the raw text: no state is carried on the token.
      const match = ext.pattern.exec(token.raw);
      return escapeHtml(match ? ext.render(match) : token.raw);
    },
  };
}

function parseMarkdownHtml(
  source: string,
  extensions: readonly MarkdownInlineExtension[],
): string {
  const marked = new Marked({
    gfm: true,
    breaks: false,
    renderer: {
      // CSP img-src is none: render markdown image alt text instead of <img>.
      image(token): string {
        return escapeHtml(token.text);
      },
    },
    extensions: extensions.map(createInlineExtension),
  });
  return marked.parse(source, { async: false });
}

function isDisabledCheckbox(el: Element): boolean {
  return (
    el.getAttribute("type")?.toLowerCase() === "checkbox" &&
    el.hasAttribute("disabled")
  );
}

function createPurifier(): ReturnType<typeof DOMPurify> {
  const purifier = DOMPurify(window);
  purifier.addHook("beforeSanitizeElements", (node) => {
    if (node instanceof Element && node.nodeName === "IMG") {
      const el = node;
      if (el.namespaceURI === "http://www.w3.org/1999/xhtml" && el.parentNode) {
        const alt = el.getAttribute("alt") ?? "";
        el.parentNode.replaceChild(el.ownerDocument.createTextNode(alt), el);
      }
    }
  });
  purifier.addHook("uponSanitizeElement", (node, data) => {
    if (
      data.tagName === "input" &&
      node instanceof Element &&
      !isDisabledCheckbox(node)
    ) {
      node.parentNode?.removeChild(node);
    }
  });
  return purifier;
}

const purifier = createPurifier();

function convertElement(el: Element): readonly MarkdownNode[] {
  const children = convertChildren(el);
  if (el.tagName === "INPUT") {
    if (!isDisabledCheckbox(el)) {
      return [];
    }
    return [
      {
        tag: MarkdownTag.Checkbox,
        checked: el.hasAttribute("checked"),
        children: [],
      },
    ];
  }
  if (el.tagName === "A") {
    const href = safeHttpUrl(el.getAttribute("href") ?? undefined);
    // Only http(s) links are kept, as plain anchors without target="_blank".
    if (!href) {
      return children;
    }
    return [{ tag: MarkdownTag.A, href, rel: "noopener noreferrer", children }];
  }
  const tag = TAG_MAP[el.tagName];
  if (!tag) {
    return children;
  }
  return [buildNode(tag, el, children)];
}

function buildNode(
  tag: MarkdownTag,
  el: Element,
  children: readonly MarkdownNode[],
): MarkdownNode {
  if (ALIGN_TAGS[tag]) {
    const rawAlign = el.getAttribute("align")?.toLowerCase() ?? "";
    return ALIGN_VALUES.has(rawAlign)
      ? { tag, align: rawAlign, children }
      : { tag, children };
  }
  if (tag === MarkdownTag.Pre) {
    // The fence's closing newline is not part of the code: keeping it renders an empty last line.
    const first = el.firstElementChild;
    const cls =
      first?.tagName === "CODE" ? (first.getAttribute("class") ?? "") : "";
    const language = /(?:^|\s)language-([^\s]+)/i.exec(cls)?.[1];
    const trimmed = withoutTrailingNewline(children);
    return language
      ? { tag, language, children: trimmed }
      : { tag, children: trimmed };
  }
  if (tag === MarkdownTag.Ol) {
    const rawStart = el.getAttribute("start");
    const parsed =
      rawStart === null ? Number.NaN : Number.parseInt(rawStart, 10);
    return Number.isFinite(parsed)
      ? { tag, start: parsed, children }
      : { tag, children };
  }
  return { tag, children };
}

/** Drops exactly one trailing "\n" from the last text leaf of a node list. */
function withoutTrailingNewline(
  nodes: readonly MarkdownNode[],
): readonly MarkdownNode[] {
  const last = nodes.at(-1);
  if (last === undefined) {
    return nodes;
  }
  if (last.tag === MarkdownTag.Text) {
    const text = last.text ?? "";
    if (!text.endsWith("\n")) {
      return nodes;
    }
    const trimmed = text.slice(0, -1);
    return trimmed.length > 0
      ? [...nodes.slice(0, -1), { ...last, text: trimmed }]
      : nodes.slice(0, -1);
  }
  const inner = withoutTrailingNewline(last.children);
  return inner === last.children
    ? nodes
    : [...nodes.slice(0, -1), { ...last, children: inner }];
}

function convertChildren(parent: Node): readonly MarkdownNode[] {
  const nodes: MarkdownNode[] = [];
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.nodeValue ?? "";
      if (text.length > 0) {
        nodes.push({ tag: MarkdownTag.Text, text, children: [] });
      }
    } else if (child instanceof Element) {
      nodes.push(...convertElement(child));
    }
  }
  return nodes;
}

/**
 * Renders untrusted markdown to a strictly allowlisted node tree:
 * marked (GFM) -> DOMPurify -> typed AST rendered declaratively by Angular
 * (no bypassSecurityTrust*, no innerHTML, no images, http(s) links only).
 */
export function renderMarkdownNodes(
  source: string,
  extensions: readonly MarkdownInlineExtension[] = [],
): readonly MarkdownNode[] {
  if (!source) {
    return [];
  }
  const rawHtml = parseMarkdownHtml(source, extensions);
  const fragment = purifier.sanitize(rawHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ADD_URI_SAFE_ATTR: URI_SAFE_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
    FORBID_CONTENTS,
    RETURN_DOM_FRAGMENT: true,
  });
  return fragmentNodes(fragment, source);
}

/**
 * The nodes of a sanitized fragment. DOMPurify returns null when it cannot parse the input; the
 * source is then shown as plain text, so the reader still sees it and no markup gets through.
 */
export function fragmentNodes(
  fragment: DocumentFragment | null,
  source: string,
): readonly MarkdownNode[] {
  if (fragment === null) {
    return [
      {
        tag: MarkdownTag.P,
        children: [{ tag: MarkdownTag.Text, text: source, children: [] }],
      },
    ];
  }
  return convertChildren(fragment);
}
