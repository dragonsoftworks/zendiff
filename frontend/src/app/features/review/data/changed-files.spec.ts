import {
  ChangeKind,
  FileClass,
  type FileChange,
  classify,
  currentObjectId,
  filterIndexed,
  group,
  headerCounts,
  indexFiles,
  isGenerated,
  isViewed,
  matches,
  parseFilter,
} from "./changed-files";
import { change } from "./review-page.testing";

const file = (path: string, over: Partial<FileChange> = {}): FileChange =>
  change(path, { oldObjectId: "o1", newObjectId: "n1", ...over });

describe("classify", () => {
  it.each([
    "src/test/java/A.java",
    "web/tests/x.ts",
    "a/__tests__/b.ts",
    "a/spec/b.rb",
    "src/FooTest.java",
    "src/FooTests.java",
    "src/foo.test.ts",
    "src/foo.spec.ts",
    "src/foo_test.go",
    "src/test_foo.py",
    "test/a.ts",
  ])("%s is test", (p) => expect(classify(p)).toBe(FileClass.Test));

  it.each([
    "pom.xml",
    "a/package.json",
    "package-lock.json",
    "yarn.lock",
    "ci.yml",
    "a/b.yaml",
    "Dockerfile",
    "svc/Dockerfile",
    ".github/workflows/ci.yml",
    ".github/CODEOWNERS",
    "x/.github/a.md",
    "README.md",
    "docs/guide.markdown",
    "docs/manual.adoc",
    "docs/index.rst",
    "notes.txt",
    "LICENSE",
    "sub/license",
    "CHANGELOG",
    "docs/Notice",
    "docs/img/flow.png",
    "/docs/diagram.svg",
  ])("%s is other", (p) => expect(classify(p)).toBe(FileClass.Other));

  it.each([
    "src/App.java",
    "src/contest.ts",
    "src/latest/a.ts",
    "src/Tester.java",
    "src/LICENSE.java",
    "/src/assets/onboarding/legacy-hero.png",
    "src/assets/check.svg",
  ])("%s is app", (p) => expect(classify(p)).toBe(FileClass.App));

  it("test wins over other", () => {
    expect(classify("src/test/resources/a.yml")).toBe(FileClass.Test);
  });
});

describe("isGenerated", () => {
  it.each([
    "package-lock.json",
    "a/yarn.lock",
    "app.min.js",
    "a.min.css",
    "a.js.map",
    "Cargo.lock",
  ])("%s", (p) => expect(isGenerated(p)).toBe(true));
  it.each(["src/a.ts", "min.ts", "pom.xml", "mapper.ts"])("%s not", (p) =>
    expect(isGenerated(p)).toBe(false),
  );
});

describe("group", () => {
  it("orders groups, sorts by path, omits empty ones", () => {
    const g = group([
      file("z/Z.java"),
      file("pom.xml"),
      file("a/A.java"),
      file("a/ATest.java"),
    ]);
    expect(g.map((x) => x.id)).toEqual([
      FileClass.App,
      FileClass.Test,
      FileClass.Other,
    ]);
    expect(g[0]?.files.map((f) => f.path)).toEqual(["a/A.java", "z/Z.java"]);
  });

  it("shows Other only when non-empty", () => {
    expect(group([file("a/A.java")]).map((x) => x.id)).toEqual([FileClass.App]);
    expect(group([])).toEqual([]);
  });

  it("does not mutate the input order", () => {
    const input = [file("b.ts"), file("a.ts")];
    group(input);
    expect(input.map((f) => f.path)).toEqual(["b.ts", "a.ts"]);
  });
});

describe("filter", () => {
  it("parses terms and exclusions", () => {
    expect(parseFilter("  Foo  -bar  baz ")).toEqual({
      include: ["foo", "baz"],
      exclude: ["bar"],
    });
    expect(parseFilter("-")).toEqual({ include: [], exclude: [] });
  });

  it("ANDs terms, case-insensitively", () => {
    const f = file("src/Order/Service.java");
    expect(matches(f, parseFilter("order service"))).toBe(true);
    expect(matches(f, parseFilter("order missing"))).toBe(false);
  });

  it("excludes", () => {
    const f = file("src/a.spec.ts");
    expect(matches(f, parseFilter("src -spec"))).toBe(false);
    expect(matches(f, parseFilter("src -zzz"))).toBe(true);
  });

  it("ignores diacritics both ways", () => {
    expect(matches(file("src/café.ts"), parseFilter("CAFE"))).toBe(true);
    expect(matches(file("src/cafe.ts"), parseFilter("café"))).toBe(true);
  });

  it("matches the old path of a rename, and excludes by it", () => {
    const f = file("new/B.ts", {
      kind: ChangeKind.RENAME,
      oldPath: "old/A.ts",
    });
    expect(matches(f, parseFilter("old/a"))).toBe(true);
    expect(matches(f, parseFilter("-old"))).toBe(false);
  });

  it("empty filter keeps everything", () => {
    const idx = indexFiles([file("a"), file("b")]);
    expect(filterIndexed(idx, parseFilter("")).length).toBe(2);
  });
});

describe("viewed and header", () => {
  it("uses newObjectId, oldObjectId for deletes", () => {
    const del = change("d.ts", { kind: ChangeKind.DELETE, oldObjectId: "OLD" });
    delete del.newObjectId;
    expect(currentObjectId(del)).toBe("OLD");
    expect(isViewed(del, new Map([["d.ts", "old"]]))).toBe(true);
    const mod = file("m.ts");
    expect(isViewed(mod, new Map([["m.ts", "n1"]]))).toBe(true);
  });

  it("a changed object id clears the mark", () => {
    expect(isViewed(file("m.ts"), new Map([["m.ts", "stale"]]))).toBe(false);
    expect(isViewed(file("m.ts"), new Map())).toBe(false);
  });

  it("counts viewed among the filtered files", () => {
    const all = [file("a.ts"), file("b.ts"), file("c.ts")];
    const marks = new Map([
      ["a.ts", "n1"],
      ["c.ts", "n1"],
    ]);
    const filtered = filterIndexed(indexFiles(all), parseFilter("a.ts b.ts"));
    const none = filterIndexed(indexFiles(all), parseFilter("a.ts"));
    expect(headerCounts(all, filtered, marks)).toEqual({
      filtered: 0,
      total: 3,
      viewed: 0,
    });
    const counts = headerCounts(all, none, marks);
    expect(counts).toEqual({ filtered: 1, total: 3, viewed: 1 });
  });
});

describe("3,000 files", () => {
  it("folds each list once; a filter pass folds nothing", () => {
    const files = Array.from({ length: 3000 }, (_, i) =>
      file(`src/módulo${i % 50}/File${i}.ts`),
    );
    const spy = vi.spyOn(String.prototype, "normalize");
    const idx = indexFiles(files);
    expect(spy).toHaveBeenCalledTimes(3000);
    const filter = parseFilter("MODULO7 -file1");
    spy.mockClear();
    const out = filterIndexed(idx, filter);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(out.length).toBeGreaterThan(0);
    expect(
      out.every(
        (f) => f.path.includes("módulo7/") && !f.path.includes("File1"),
      ),
    ).toBe(true);
  });
});
