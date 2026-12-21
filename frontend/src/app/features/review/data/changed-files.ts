/** Pure model of the changed-files list (UI.md section 4). Framework-free. */
import { ChangeKind } from "../../../api";
import type { FileChangeResponse } from "../../../api";

export { ChangeKind };
export type FileChange = FileChangeResponse;

export enum FileClass {
  App = "app",
  Test = "test",
  Other = "other",
}

export interface FileGroup<T extends FileChange = FileChange> {
  readonly id: FileClass;
  readonly files: readonly T[];
}

export interface FilterTerms {
  readonly include: readonly string[];
  readonly exclude: readonly string[];
}

export interface HeaderCounts {
  readonly filtered: number;
  readonly total: number;
  readonly viewed: number;
}

/** Viewed marks: path -> object id the mark was made at. */
export type ViewedMarks = ReadonlyMap<string, string>;

const TEST_DIRS = ["/test/", "/tests/", "/__tests__/", "/spec/"];
/** Documentation folders: everything in them (text, images, diagrams) is Other. */
const DOC_DIRS = ["/docs/", "/doc/"];
const TEST_NAME = /(?:Tests?\.[^.]|\.(?:test|spec)\.|_test\.|^test_[^.]*\.)/;
const OTHER_NAMES = new Set([
  "pom.xml",
  "package.json",
  "dockerfile",
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "cargo.lock",
  "composer.lock",
  "gemfile.lock",
  "poetry.lock",
  "go.sum",
  "license",
  "changelog",
  "notice",
]);
const OTHER_EXTS = [
  ".yml",
  ".yaml",
  ".md",
  ".markdown",
  ".adoc",
  ".rst",
  ".txt",
];
const GENERATED_NAMES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "cargo.lock",
  "composer.lock",
  "gemfile.lock",
  "poetry.lock",
  "go.sum",
  "npm-shrinkwrap.json",
]);

const fileName = (path: string): string =>
  path.slice(path.lastIndexOf("/") + 1);

export function classify(path: string): FileClass {
  const name = fileName(path);
  const slashed = "/" + path;
  if (TEST_DIRS.some((d) => slashed.includes(d)) || TEST_NAME.test(name)) {
    return FileClass.Test;
  }
  const lower = name.toLowerCase();
  if (
    OTHER_NAMES.has(lower) ||
    OTHER_EXTS.some((ext) => lower.endsWith(ext)) ||
    DOC_DIRS.some((d) => slashed.includes(d)) ||
    lower.startsWith(".github/") ||
    path.startsWith(".github/") ||
    slashed.includes("/.github/")
  ) {
    return FileClass.Other;
  }
  return FileClass.App;
}

export function isGenerated(path: string): boolean {
  const lower = fileName(path).toLowerCase();
  return (
    GENERATED_NAMES.has(lower) ||
    /\.min\.[^.]+$/.test(lower) ||
    lower.endsWith(".map")
  );
}

const compareByPath = (a: FileChange, b: FileChange): number =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : 0;

const GROUP_ORDER: readonly FileClass[] = [
  FileClass.App,
  FileClass.Test,
  FileClass.Other,
];

/** Ordered groups (app, test, other); empty groups omitted; by path inside. */
export function group<T extends FileChange>(
  files: readonly T[],
): FileGroup<T>[] {
  const buckets: Record<FileClass, T[]> = {
    [FileClass.App]: [],
    [FileClass.Test]: [],
    [FileClass.Other]: [],
  };
  for (const f of files) {
    buckets[classify(f.path)].push(f);
  }
  return GROUP_ORDER.filter((id) => buckets[id].length > 0).map((id) => ({
    id,
    files: buckets[id].sort(compareByPath),
  }));
}

export const foldText = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase();

export function parseFilter(text: string): FilterTerms {
  const include: string[] = [];
  const exclude: string[] = [];
  for (const raw of foldText(text).split(/\s+/)) {
    if (raw === "" || raw === "-") continue;
    if (raw.startsWith("-")) exclude.push(raw.slice(1));
    else include.push(raw);
  }
  return { include, exclude };
}

/** One-off check; for lists use indexFiles so haystacks are folded once. */
export function matches(file: FileChange, filter: FilterTerms): boolean {
  return matchesHaystack(haystackOf(file), filter);
}

const haystackOf = (file: FileChange): string =>
  foldText(
    file.oldPath === undefined ? file.path : `${file.path}\n${file.oldPath}`,
  );

const matchesHaystack = (haystack: string, filter: FilterTerms): boolean =>
  filter.include.every((t) => haystack.includes(t)) &&
  !filter.exclude.some((t) => haystack.includes(t));

export interface IndexedFiles<T extends FileChange = FileChange> {
  readonly files: readonly T[];
  readonly haystacks: readonly string[];
}

/** Fold every path once per list; filter passes then do no normalization. */
export function indexFiles<T extends FileChange>(
  files: readonly T[],
): IndexedFiles<T> {
  return { files, haystacks: files.map(haystackOf) };
}

export function filterIndexed<T extends FileChange>(
  index: IndexedFiles<T>,
  filter: FilterTerms,
): T[] {
  if (filter.include.length === 0 && filter.exclude.length === 0) {
    return [...index.files];
  }
  return index.files.filter((_, i) =>
    matchesHaystack(index.haystacks[i] ?? "", filter),
  );
}

/** The object id a viewed mark is keyed to: new id, or old id for deletes. */
export function currentObjectId(file: FileChange): string | undefined {
  return file.kind === ChangeKind.DELETE ? file.oldObjectId : file.newObjectId;
}

export function isViewed(file: FileChange, viewed: ViewedMarks): boolean {
  const id = currentObjectId(file);
  if (id === undefined) return false;
  const mark = viewed.get(file.path);
  return mark !== undefined && mark.toLowerCase() === id.toLowerCase();
}

export function headerCounts(
  all: readonly FileChange[],
  filtered: readonly FileChange[],
  viewed: ViewedMarks,
): HeaderCounts {
  return {
    filtered: filtered.length,
    total: all.length,
    viewed: filtered.filter((f) => isViewed(f, viewed)).length,
  };
}
