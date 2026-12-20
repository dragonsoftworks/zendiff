/** Pure model of the changed-files list (UI.md section 4). Framework-free. */

export enum FileChangeKind {
  Add = "ADD",
  Modify = "MODIFY",
  Delete = "DELETE",
  Rename = "RENAME",
}

/** Matches the backend FileChange contract; swap for the generated type later. */
export interface FileChangeView {
  readonly path: string;
  readonly oldPath: string | null;
  readonly kind: FileChangeKind;
  readonly oldObjectId: string | null;
  readonly newObjectId: string | null;
  readonly trackingId: string | null;
}

export enum FileClass {
  App = "app",
  Test = "test",
  Other = "other",
}

export interface FileGroup<T extends FileChangeView = FileChangeView> {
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
export type ViewedMarks =
  | ReadonlyMap<string, string>
  | Readonly<Record<string, string>>;

const TEST_DIRS = ["/test/", "/tests/", "/__tests__/", "/spec/"];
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
]);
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
    lower.endsWith(".yml") ||
    lower.endsWith(".yaml") ||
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

const compareByPath = (a: FileChangeView, b: FileChangeView): number =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : 0;

const GROUP_ORDER: readonly FileClass[] = [
  FileClass.App,
  FileClass.Test,
  FileClass.Other,
];

/** Ordered groups (app, test, other); empty groups omitted; by path inside. */
export function group<T extends FileChangeView>(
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
export function matches(file: FileChangeView, filter: FilterTerms): boolean {
  return matchesHaystack(haystackOf(file), filter);
}

const haystackOf = (file: FileChangeView): string =>
  foldText(file.oldPath === null ? file.path : `${file.path}\n${file.oldPath}`);

const matchesHaystack = (haystack: string, filter: FilterTerms): boolean =>
  filter.include.every((t) => haystack.includes(t)) &&
  !filter.exclude.some((t) => haystack.includes(t));

export interface IndexedFiles<T extends FileChangeView = FileChangeView> {
  readonly files: readonly T[];
  readonly haystacks: readonly string[];
}

/** Fold every path once per list; filter passes then do no normalization. */
export function indexFiles<T extends FileChangeView>(
  files: readonly T[],
): IndexedFiles<T> {
  return { files, haystacks: files.map(haystackOf) };
}

export function filterIndexed<T extends FileChangeView>(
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
export function currentObjectId(file: FileChangeView): string | null {
  return file.kind === FileChangeKind.Delete
    ? file.oldObjectId
    : file.newObjectId;
}

export function isViewed(file: FileChangeView, viewed: ViewedMarks): boolean {
  const id = currentObjectId(file);
  if (id === null) return false;
  const mark =
    viewed instanceof Map
      ? viewed.get(file.path)
      : (viewed as Record<string, string>)[file.path];
  return mark !== undefined && mark.toLowerCase() === id.toLowerCase();
}

export function headerCounts(
  all: readonly FileChangeView[],
  filtered: readonly FileChangeView[],
  viewed: ViewedMarks,
): HeaderCounts {
  return {
    filtered: filtered.length,
    total: all.length,
    viewed: filtered.filter((f) => isViewed(f, viewed)).length,
  };
}
