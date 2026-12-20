import { AnchorKind, Side, ThreadStatus } from "./threads";
import type { CommentThreadView, CommentView, Identity } from "./threads";

export const BASE_TIME = "2026-12-20T10:00:00.000Z";
export const BASE_TIME_MS = Date.parse(BASE_TIME);

export function makeIdentity(overrides: Partial<Identity> = {}): Identity {
  return {
    id: overrides.id ?? "u-1",
    displayName: overrides.displayName ?? "Alice Smith",
    isGroup: overrides.isGroup ?? false,
  };
}

export function makeComment(overrides: Partial<CommentView> = {}): CommentView {
  return {
    id: overrides.id ?? "c-1",
    ...(overrides.parentId !== undefined
      ? { parentId: overrides.parentId }
      : {}),
    author: overrides.author ?? makeIdentity(),
    body: overrides.body ?? "Please check this edge case.",
    createdAt: overrides.createdAt ?? BASE_TIME,
    updatedAt: overrides.updatedAt ?? overrides.createdAt ?? BASE_TIME,
    system: overrides.system ?? false,
    ...(overrides.role !== undefined ? { role: overrides.role } : {}),
  };
}

export function makeThread(
  overrides: Partial<CommentThreadView> = {},
): CommentThreadView {
  return {
    id: overrides.id ?? "t-1",
    anchor: overrides.anchor ?? {
      kind: AnchorKind.LINE,
      path: "src/app.ts",
      side: Side.RIGHT,
      startLine: 10,
      endLine: 10,
    },
    revisionId: overrides.revisionId ?? "rev-1",
    status: overrides.status ?? ThreadStatus.OPEN,
    resolvable: overrides.resolvable ?? true,
    comments: overrides.comments ?? [makeComment()],
    updatedAt: overrides.updatedAt ?? BASE_TIME,
    ...(overrides.pending !== undefined ? { pending: overrides.pending } : {}),
    ...(overrides.error !== undefined ? { error: overrides.error } : {}),
  };
}
