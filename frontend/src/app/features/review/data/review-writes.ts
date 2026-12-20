import type { AppError } from "../../../shared/util/app-error";

/** The optimistic writes of the review screen. */
export enum WriteKind {
  NewThread = "new-thread",
  Reply = "reply",
  Status = "status",
  Decision = "decision",
  Viewed = "viewed",
}

/** A write that failed and was rolled back; `retry` sends it again (never automatic). */
export interface WriteFailure {
  readonly id: number;
  readonly kind: WriteKind;
  /** Path or thread id the write was about; "" for the decision. */
  readonly subject: string;
  readonly error: AppError;
  readonly retry: () => Promise<boolean>;
}
