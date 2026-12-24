import { ChangeKind } from "../data/review-ui.facade";
import {
  ByteUnit,
  binaryIconName,
  binaryTitleLabel,
  changeKindIcon,
  changeKindLabel,
  hasRenamePath,
  renamePathText,
  splitFilePath,
  toByteSizeDisplay,
} from "./file-display";

describe("file-display helpers", () => {
  it("splits POSIX paths into directory prefix and file name", () => {
    expect(splitFilePath("src/app/review/diff.component.ts")).toEqual({
      dir: "src/app/review/",
      name: "diff.component.ts",
    });
    expect(splitFilePath("README.md")).toEqual({
      dir: "",
      name: "README.md",
    });
  });

  it("returns the previous path only for renames with a non-empty oldPath", () => {
    expect(
      hasRenamePath({
        kind: ChangeKind.RENAME,
        oldPath: "src/old/widget.ts",
        path: "src/new/widget.ts",
      }),
    ).toBe("src/old/widget.ts");
    expect(
      hasRenamePath({
        kind: ChangeKind.RENAME,
        oldPath: "",
        path: "src/new/widget.ts",
      }),
    ).toBeUndefined();
    expect(
      hasRenamePath({
        kind: ChangeKind.MODIFY,
        oldPath: "src/old/widget.ts",
        path: "src/new/widget.ts",
      }),
    ).toBeUndefined();
  });
});

describe("file-display kinds and sizes", () => {
  it("maps change kinds to icons, labels, and binary placeholder metadata", () => {
    expect(changeKindIcon(ChangeKind.ADD)).toBe("file-plus");
    expect(changeKindIcon(ChangeKind.MODIFY)).toBe("file-diff");
    expect(changeKindIcon(ChangeKind.DELETE)).toBe("file-minus");
    expect(changeKindIcon(ChangeKind.RENAME)).toBe("file-symlink");

    expect(changeKindLabel(ChangeKind.ADD)).toBe("Added");
    expect(changeKindLabel(ChangeKind.MODIFY)).toBe("Modified");
    expect(changeKindLabel(ChangeKind.DELETE)).toBe("Deleted");
    expect(changeKindLabel(ChangeKind.RENAME)).toBe("Renamed");

    expect(binaryIconName(ChangeKind.ADD)).toBe("file-plus");
    expect(binaryIconName(ChangeKind.DELETE)).toBe("file-minus");
    expect(binaryIconName(ChangeKind.MODIFY)).toBe("file");
    expect(binaryIconName(ChangeKind.RENAME)).toBe("file");

    expect(binaryTitleLabel(ChangeKind.ADD)).toBe("Binary file added");
    expect(binaryTitleLabel(ChangeKind.DELETE)).toBe("Binary file deleted");
    expect(binaryTitleLabel(ChangeKind.MODIFY)).toBe("Binary file");
    expect(binaryTitleLabel(ChangeKind.RENAME)).toBe("Binary file");
  });

  it("scales byte counts in binary 1024 units and clamps negatives to zero", () => {
    expect(toByteSizeDisplay(-5)).toEqual({ value: 0, unit: ByteUnit.Bytes });
    expect(toByteSizeDisplay(512)).toEqual({
      value: 512,
      unit: ByteUnit.Bytes,
    });
    expect(toByteSizeDisplay(2560)).toEqual({
      value: 2.5,
      unit: ByteUnit.Kilobytes,
    });
    expect(toByteSizeDisplay(2 * 1024 * 1024 + 512 * 1024)).toEqual({
      value: 2.5,
      unit: ByteUnit.Megabytes,
    });
  });
});

describe("renamePathText", () => {
  const cases: [string, string, string, string][] = [
    [
      "same dir, name changes",
      "src/old.ts",
      "src/new.ts",
      "src/{old.ts → new.ts}",
    ],
    [
      "same name, dir changes",
      "src/main/java/com/northwind/harbor/billing/InvoiceService.java",
      "src/main/java/com/northwind/harbor/invoicing/InvoiceService.java",
      "src/main/java/com/northwind/harbor/{billing → invoicing}/InvoiceService.java",
    ],
    ["nothing shared", "a/x.ts", "b/y.ts", "{a/x.ts → b/y.ts}"],
    [
      "dirs and name differ",
      "src/a/x.ts",
      "src/b/y.ts",
      "src/{a/x.ts → b/y.ts}",
    ],
    ["only name at root", "old.ts", "new.ts", "{old.ts → new.ts}"],
    ["moved out of root", "x.ts", "src/x.ts", "{ → src}/x.ts"],
    ["moved into root", "src/x.ts", "x.ts", "{src → }/x.ts"],
    ["deep move keeps tail", "a/b/c/x.ts", "a/d/c/x.ts", "a/{b → d}/c/x.ts"],
    [
      "segments never split",
      "src/foo/a.ts",
      "src/foobar/a.ts",
      "src/{foo → foobar}/a.ts",
    ],
    [
      "drops leading slash",
      "/src/old.ts",
      "/src/new.ts",
      "src/{old.ts → new.ts}",
    ],
  ];
  for (const [label, from, to, expected] of cases) {
    it(label, () => {
      expect(renamePathText(from, to)).toBe(expected);
    });
  }
});
