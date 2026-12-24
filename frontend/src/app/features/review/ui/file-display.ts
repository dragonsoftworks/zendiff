import type { IconName } from "../../../shared/ui/icon/icons";
import { ChangeKind } from "../data/review-ui.facade";

/** Structural subset of `FileChangeResponse` that also accepts nullable `oldPath`. */
export interface FileChangeDisplay {
  readonly path: string;
  readonly oldPath?: string | null | undefined;
  readonly kind: ChangeKind;
}

export interface FilePathParts {
  readonly dir: string;
  readonly name: string;
}

/** Splits a POSIX-style repository path into its directory prefix (with trailing `/`) and file name. */
export function splitFilePath(path: string): FilePathParts {
  const slash = path.lastIndexOf("/");
  if (slash === -1) {
    return { dir: "", name: path };
  }
  return {
    dir: path.slice(0, slash + 1),
    name: path.slice(slash + 1),
  };
}

export interface RenamePathParts {
  /** Shared leading folders, with trailing `/` (empty when none). */
  readonly prefix: string;
  readonly oldMid: string;
  readonly newMid: string;
  /** Shared trailing part, with leading `/` (empty when none). */
  readonly suffix: string;
}

/**
 * Git's rename form: shared leading and trailing path segments are written once,
 * the difference sits in `{old → new}`. Splits on `/` only; a leading `/` is dropped.
 */
export function renamePathParts(
  oldPath: string,
  newPath: string,
): RenamePathParts {
  const oldSegs = oldPath.replace(/^\/+/, "").split("/");
  const newSegs = newPath.replace(/^\/+/, "").split("/");
  const shortest = Math.min(oldSegs.length, newSegs.length);
  let lead = 0;
  while (lead < shortest - 1 && oldSegs[lead] === newSegs[lead]) {
    lead += 1;
  }
  let trail = 0;
  while (
    trail < shortest - lead &&
    oldSegs[oldSegs.length - 1 - trail] === newSegs[newSegs.length - 1 - trail]
  ) {
    trail += 1;
  }
  const join = (segs: string[], from: number, to: number): string =>
    segs.slice(from, to).join("/");
  return {
    prefix: lead > 0 ? `${join(newSegs, 0, lead)}/` : "",
    oldMid: join(oldSegs, lead, oldSegs.length - trail),
    newMid: join(newSegs, lead, newSegs.length - trail),
    suffix:
      trail > 0
        ? `/${join(newSegs, newSegs.length - trail, newSegs.length)}`
        : "",
  };
}

/** The rename form as one string, for titles. */
export function renamePathText(oldPath: string, newPath: string): string {
  const { prefix, oldMid, newMid, suffix } = renamePathParts(oldPath, newPath);
  return `${prefix}{${oldMid} → ${newMid}}${suffix}`;
}

/** True when a file change represents a rename with a known previous path. */
export function hasRenamePath(file: FileChangeDisplay): string | undefined {
  if (file.kind !== ChangeKind.RENAME) {
    return undefined;
  }
  return file.oldPath !== null &&
    file.oldPath !== undefined &&
    file.oldPath !== ""
    ? file.oldPath
    : undefined;
}

/** Icon name for a file change kind. */
export function changeKindIcon(kind: ChangeKind): IconName {
  switch (kind) {
    case ChangeKind.ADD:
      return "file-plus";
    case ChangeKind.MODIFY:
      return "file-diff";
    case ChangeKind.DELETE:
      return "file-minus";
    case ChangeKind.RENAME:
      return "file-symlink";
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

/** Localized label for a file change kind. */
export function changeKindLabel(kind: ChangeKind): string {
  switch (kind) {
    case ChangeKind.ADD:
      return $localize`:@@review.file.kind.add:Added`;
    case ChangeKind.MODIFY:
      return $localize`:@@review.file.kind.modify:Modified`;
    case ChangeKind.DELETE:
      return $localize`:@@review.file.kind.delete:Deleted`;
    case ChangeKind.RENAME:
      return $localize`:@@review.file.kind.rename:Renamed`;
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

/** Binary unit for displaying file sizes via Angular's `DecimalPipe`. */
export enum ByteUnit {
  Bytes = "B",
  Kilobytes = "KB",
  Megabytes = "MB",
}

export interface ByteSizeDisplay {
  readonly value: number;
  readonly unit: ByteUnit;
}

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = 1024 * 1024;

/** Converts a byte count into a scaled value and unit (binary 1024 base) for `DecimalPipe`. */
export function toByteSizeDisplay(bytes: number): ByteSizeDisplay {
  const safe = Math.max(0, bytes);
  if (safe < BYTES_PER_KB) {
    return { value: safe, unit: ByteUnit.Bytes };
  }
  if (safe < BYTES_PER_MB) {
    return { value: safe / BYTES_PER_KB, unit: ByteUnit.Kilobytes };
  }
  return { value: safe / BYTES_PER_MB, unit: ByteUnit.Megabytes };
}

/** Icon name for a binary file placeholder based on change kind. */
export function binaryIconName(kind: ChangeKind): IconName {
  switch (kind) {
    case ChangeKind.ADD:
      return "file-plus";
    case ChangeKind.DELETE:
      return "file-minus";
    case ChangeKind.MODIFY:
    case ChangeKind.RENAME:
      return "file";
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

/** Localized title for a binary file placeholder based on change kind. */
export function binaryTitleLabel(kind: ChangeKind): string {
  switch (kind) {
    case ChangeKind.ADD:
      return $localize`:@@review.placeholder.binaryAdded:Binary file added`;
    case ChangeKind.DELETE:
      return $localize`:@@review.placeholder.binaryDeleted:Binary file deleted`;
    case ChangeKind.MODIFY:
    case ChangeKind.RENAME:
      return $localize`:@@review.placeholder.binary:Binary file`;
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}
