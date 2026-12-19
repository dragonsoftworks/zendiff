/**
 * Places a line-anchored comment thread on a later revision of its file, or flags it outdated.
 *
 * <p>Rules (FR-10): an anchored range is placed when every anchored line survives unchanged and the
 * lines stay adjacent; it then keeps its content and gets new line numbers (moved when lines above
 * were inserted or deleted). When any anchored line is edited or deleted, or a line is inserted
 * inside the range, the thread is outdated at its best-known position: the lines between the
 * nearest unchanged lines around the range. Lines compare exactly: line terminators (LF, CRLF, CR)
 * are normalized, every other whitespace change counts as an edit, as the providers do; other
 * separators (form feed, vertical tab, U+0085, U+2028, U+2029) stay inside a line.
 *
 * <p>Named interface {@code anchoring}, so modules may use it (Modulith exposes only a module's
 * root package otherwise).
 */
@NamedInterface("anchoring")
package com.dragonsoftworks.zendiff.shared.anchoring;

import org.springframework.modulith.NamedInterface;
