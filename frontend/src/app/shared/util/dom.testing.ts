// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
/** Typed DOM access for specs: narrowing by `instanceof` instead of type assertions. */

/** The host element of a fixture or debug element's native node. */
export function host(source: { readonly nativeElement: unknown }): HTMLElement {
  return element(source.nativeElement);
}

/** The first element matching `selector` under `root`, narrowed to `type`; throws when absent or of another type. */
export function found<T extends Element>(
  root: ParentNode,
  selector: string,
  type: abstract new () => T,
): T {
  const node = root.querySelector(selector);
  if (!(node instanceof type)) {
    throw new Error(`${selector} is not a ${type.name}`);
  }
  return node;
}

/** `node` as an element; throws when it is none (a route harness has `null` before the first navigation). */
export function element(node: unknown): HTMLElement {
  if (!(node instanceof HTMLElement)) throw new Error("not an element");
  return node;
}

/** A layout box for stubbed `getBoundingClientRect` (jsdom has no layout): `top` or `bottom` and `height` place it. */
export function rect(box: {
  top?: number;
  bottom?: number;
  height?: number;
}): DOMRect {
  const height = box.height ?? 0;
  const top = box.top ?? (box.bottom === undefined ? 0 : box.bottom - height);
  return new DOMRect(0, top, 0, height);
}
