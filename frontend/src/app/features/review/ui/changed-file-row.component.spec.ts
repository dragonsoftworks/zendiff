import { TestBed } from "@angular/core/testing";
import { ChangeKind } from "../data/file-content";
import { createChangedFileRow } from "./changed-file-row.testing";

describe("ChangedFileRowComponent", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it("shows file name only, and kind icon label per change kind", () => {
    const cases: readonly { kind: ChangeKind; label: string }[] = [
      { kind: ChangeKind.ADD, label: "Added" },
      { kind: ChangeKind.MODIFY, label: "Modified" },
      { kind: ChangeKind.DELETE, label: "Deleted" },
      { kind: ChangeKind.RENAME, label: "Renamed" },
    ];

    for (const c of cases) {
      const h = createChangedFileRow({
        file: { kind: c.kind, path: "src/app/main.ts" },
      });
      expect(h.kindIconLabel()).toBe(c.label);
      expect(h.nameText()).toBe("main.ts");
      expect(h.host.getAttribute("data-kind")).toBe(c.kind);
    }

    const rootFile = createChangedFileRow({
      file: { kind: ChangeKind.ADD, path: "Makefile" },
    });
    expect(rootFile.nameText()).toBe("Makefile");
    expect(rootFile.dirText()).toBe("");
  });

  it("shows the folder only when showDir is set", () => {
    const h = createChangedFileRow({
      file: { kind: ChangeKind.MODIFY, path: "src/app/main.ts" },
    });
    expect(h.dirText()).toBe("");
    h.fixture.componentRef.setInput("showDir", true);
    h.fixture.detectChanges();
    expect(h.dirText()).toBe("src/app/");
    expect(h.host.querySelector(".file-label")?.getAttribute("title")).toBe(
      "src/app/main.ts",
    );
  });

  it("shows only the new name for a rename, with the old path in the tooltip", () => {
    const renamed = createChangedFileRow({
      file: {
        kind: ChangeKind.RENAME,
        oldPath: "src/old.ts",
        path: "src/new.ts",
      },
    });
    expect(renamed.nameText()).toBe("new.ts");
    expect(renamed.titleText()).toBe("src/old.ts → src/new.ts");
    expect(renamed.host.querySelector("app-renamed-badge")).not.toBeNull();

    const modified = createChangedFileRow({
      file: { kind: ChangeKind.MODIFY, path: "src/a.ts" },
    });
    expect(modified.titleText()).toBe("src/a.ts");
    expect(modified.host.querySelector("app-renamed-badge")).toBeNull();
  });
});

describe("ChangedFileRowComponent states and interaction", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it("shows viewed mark and locale-formatted thread count badge only when set", () => {
    const plain = createChangedFileRow({
      file: { kind: ChangeKind.MODIFY, path: "src/a.ts" },
    });
    expect(plain.viewedMark()).toBeNull();
    expect(plain.threadBadge()).toBeNull();

    const active = createChangedFileRow({
      file: { kind: ChangeKind.MODIFY, path: "src/a.ts" },
      viewed: true,
      threadCount: 1200,
    });
    expect(active.viewedMark()).not.toBeNull();
    expect(active.threadBadge()?.textContent?.trim()).toBe("1,200");
    expect(active.threadBadge()?.getAttribute("aria-label")).toBe(
      "1200 threads",
    );

    active.fixture.componentRef.setInput("threadCount", 1);
    active.fixture.detectChanges();
    expect(active.threadBadge()?.getAttribute("aria-label")).toBe("1 thread");
  });

  it("dims generated files automatically and respects explicit generated overrides", () => {
    const lock = createChangedFileRow({
      file: { kind: ChangeKind.MODIFY, path: "frontend/package-lock.json" },
    });
    expect(lock.host.classList.contains("generated")).toBe(true);

    const normal = createChangedFileRow({
      file: { kind: ChangeKind.MODIFY, path: "src/service.ts" },
    });
    expect(normal.host.classList.contains("generated")).toBe(false);

    const overridden = createChangedFileRow({
      file: { kind: ChangeKind.MODIFY, path: "src/service.ts" },
      generated: true,
    });
    expect(overridden.host.classList.contains("generated")).toBe(true);
  });
});

describe("ChangedFileRowComponent selection and keyboard", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it("supports aria-selected, roving tabindex, and keyboard/pointer activation", () => {
    const h = createChangedFileRow({
      file: { kind: ChangeKind.MODIFY, path: "src/a.ts" },
      selected: true,
      tabIndex: -1,
    });

    expect(h.host.getAttribute("role")).toBe("option");
    expect(h.host.getAttribute("aria-selected")).toBe("true");
    expect(h.host.getAttribute("tabindex")).toBe("-1");
    expect(h.host.classList.contains("selected")).toBe(true);

    h.host.click();
    h.host.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", cancelable: true }),
    );
    h.host.dispatchEvent(
      new KeyboardEvent("keydown", { key: " ", cancelable: true }),
    );
    expect(h.activatedCount()).toBe(3);

    const handled = new KeyboardEvent("keydown", {
      key: "Enter",
      cancelable: true,
    });
    handled.preventDefault();
    h.host.dispatchEvent(handled);
    expect(h.activatedCount()).toBe(3);

    h.fixture.componentRef.setInput("selected", false);
    h.fixture.componentRef.setInput("tabIndex", 0);
    h.fixture.detectChanges();
    expect(h.host.getAttribute("aria-selected")).toBe("false");
    expect(h.host.getAttribute("tabindex")).toBe("0");
    expect(h.host.classList.contains("selected")).toBe(false);
  });
});
