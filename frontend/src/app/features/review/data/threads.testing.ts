import { recorded } from "../../../../testing/recorded.testing";
import reviewCreateThread from "../../../../testing/recorded/reviewCreateThread.json";
import type { CommentThreadResponse } from "../../../api";
import { AnchorKind, Side, ThreadStatus } from "./threads";
import type {
  CommentThreadView,
  CommentView,
  Identity,
  ThreadAnchor,
} from "./threads";

export const BASE_TIME = "2026-12-20T10:00:00.000Z";
export const BASE_TIME_MS = Date.parse(BASE_TIME);

export function makeIdentity(overrides: Partial<Identity> = {}): Identity {
  const comment =
    recorded<CommentThreadResponse>(reviewCreateThread).comments[0];
  if (comment === undefined)
    throw new Error("reviewCreateThread recording has no comment");
  const identity = comment.author;
  identity.id = overrides.id ?? "u-1";
  identity.displayName = overrides.displayName ?? "Alice Smith";
  identity.isGroup = overrides.isGroup ?? false;
  return identity;
}

export function makeAnchor(
  overrides: Partial<ThreadAnchor> = {},
): ThreadAnchor {
  const anchor = recorded<CommentThreadResponse>(reviewCreateThread).anchor;
  delete anchor.path;
  delete anchor.side;
  delete anchor.startLine;
  delete anchor.endLine;
  anchor.kind = overrides.kind ?? AnchorKind.LINE;
  if (overrides.path !== undefined) anchor.path = overrides.path;
  if (overrides.side !== undefined) anchor.side = overrides.side;
  if (overrides.startLine !== undefined) anchor.startLine = overrides.startLine;
  if (overrides.endLine !== undefined) anchor.endLine = overrides.endLine;
  return anchor;
}

export function makeComment(overrides: Partial<CommentView> = {}): CommentView {
  return {
    id: overrides.id ?? "c-1",
    ...(overrides.parentId === undefined
      ? {}
      : { parentId: overrides.parentId }),
    author: overrides.author ?? makeIdentity(),
    body: overrides.body ?? "Please check this edge case.",
    createdAt: overrides.createdAt ?? BASE_TIME,
    updatedAt: overrides.updatedAt ?? overrides.createdAt ?? BASE_TIME,
    system: overrides.system ?? false,
    ...(overrides.role === undefined ? {} : { role: overrides.role }),
  };
}

export function makeThread(
  overrides: Partial<CommentThreadView> = {},
): CommentThreadView {
  return {
    id: overrides.id ?? "t-1",
    anchor:
      overrides.anchor ??
      makeAnchor({
        kind: AnchorKind.LINE,
        path: "src/app.ts",
        side: Side.RIGHT,
        startLine: 10,
        endLine: 10,
      }),
    revisionId: overrides.revisionId ?? "rev-1",
    status: overrides.status ?? ThreadStatus.OPEN,
    resolvable: overrides.resolvable ?? true,
    comments: overrides.comments ?? [makeComment()],
    updatedAt: overrides.updatedAt ?? BASE_TIME,
    ...(overrides.pending === undefined ? {} : { pending: overrides.pending }),
    ...(overrides.error === undefined ? {} : { error: overrides.error }),
  };
}
