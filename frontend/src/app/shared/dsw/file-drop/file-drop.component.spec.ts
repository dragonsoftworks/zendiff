// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Subject } from "rxjs";
import {
  DSW_FILE_UPLOAD,
  DswFileErrorKind,
  DswFileStatus,
  FileDropComponent,
  fileAccepted,
  formatFileSize,
} from "./file-drop.component";
import type { DswFileRejection, DswFileState } from "./file-drop.component";
import { element, found } from "../../util/dom.testing";

function file(name: string, type: string, size = 10): File {
  return new File([new Uint8Array(size)], name, { type });
}

@Component({
  imports: [FileDropComponent],
  template: `<dsw-file-drop
    [accept]="accept"
    multiple
    [maxSize]="5000"
    [maxCount]="3"
    [states]="states()"
    (filesAdded)="added.push(...$event)"
    (rejected)="rejections.push(...$event)"
    (removed)="gone.push($event)"
    (retry)="retried.push($event)"
  />`,
})
class Host {
  readonly accept = "image/*,.pdf";
  readonly states = signal<ReadonlyMap<File, DswFileState>>(new Map());
  readonly added: File[] = [];
  readonly rejections: DswFileRejection[] = [];
  readonly gone: File[] = [];
  readonly retried: File[] = [];
}

function dropFiles(el: HTMLElement, files: File[]): void {
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { files } });
  el.querySelector(".zone")?.dispatchEvent(event);
}

function oneOf<T extends Element>(
  el: Element,
  selector: string,
  type: abstract new () => T,
): T {
  return found(el, selector, type);
}

function one(el: Element, selector: string): HTMLElement {
  return oneOf(el, selector, HTMLElement);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  const el = element(fixture.nativeElement);
  const flush = () => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  flush();
  const drop = (files: File[]) => {
    dropFiles(el, files);
    flush();
  };
  const rows = () => el.querySelectorAll(".file");
  return { fixture, el, flush, drop, rows };
}

/** A standalone component, optionally behind an upload port. */
function bare(port?: { upload: () => Subject<number> }) {
  if (port) {
    TestBed.configureTestingModule({
      providers: [{ provide: DSW_FILE_UPLOAD, useValue: port }],
    });
  }
  const fixture = TestBed.createComponent(FileDropComponent);
  fixture.detectChanges();
  const el = element(fixture.nativeElement);
  return { fixture, el };
}

let urls = 0;
let revoked: string[] = [];
beforeEach(() => {
  revoked = [];
  urls = 0;
  URL.createObjectURL = () => `blob:test-${++urls}`;
  URL.revokeObjectURL = (url: string) => void revoked.push(url);
});

describe("FileDropComponent input", () => {
  it("matches accept rules", () => {
    expect(fileAccepted(file("a.png", "image/png"), "image/*")).toBe(true);
    expect(fileAccepted(file("a.PDF", ""), ".pdf")).toBe(true);
    expect(fileAccepted(file("a.txt", "text/plain"), "image/png")).toBe(false);
    expect(fileAccepted(file("a.txt", "text/plain"), "")).toBe(true);
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1.5 KB");
  });

  it("offers a keyboard button that opens the native picker", () => {
    const { el } = setup();
    const input = oneOf(el, "input[type=file]", HTMLInputElement);
    const click = vi.spyOn(input, "click");
    expect(input.accept).toBe("image/*,.pdf");
    expect(input.multiple).toBe(true);
    const button = oneOf(el, "button", HTMLButtonElement);
    expect(button.querySelector("svg[appIcon]")).not.toBeNull();
    button.click();
    expect(click).toHaveBeenCalled();
  });

  it("styles drag over from a class and clears it on leave and drop", () => {
    const { el, flush, drop } = setup();
    const zone = one(el, ".zone");
    zone.dispatchEvent(new Event("dragover", { cancelable: true }));
    flush();
    expect(zone.classList).toContain("over");
    zone.dispatchEvent(new Event("dragleave"));
    flush();
    expect(zone.classList).not.toContain("over");
    zone.dispatchEvent(new Event("dragover", { cancelable: true }));
    drop([]);
    expect(zone.classList).not.toContain("over");
  });

  it("replaces the file when not multiple", () => {
    const { fixture, el } = bare();
    dropFiles(el, [file("a.png", "image/png")]);
    fixture.detectChanges();
    dropFiles(el, [file("b.png", "image/png"), file("c.png", "image/png")]);
    fixture.detectChanges();
    expect(el.querySelectorAll(".file").length).toBe(1);
    expect(one(el, ".name").textContent).toBe("b.png");
  });

  it("ignores drops when disabled", () => {
    const { fixture, el } = bare();
    fixture.componentRef.setInput("disabled", true);
    fixture.detectChanges();
    dropFiles(el, [file("a.png", "image/png")]);
    fixture.detectChanges();
    expect(el.querySelectorAll(".file").length).toBe(0);
    expect(one(el, "button").getAttribute("aria-disabled")).toBe("true");
  });
});

describe("FileDropComponent list", () => {
  it("lists accepted files with name, size and an image thumbnail", () => {
    const { fixture, drop, rows, el } = setup();
    const png = file("a.png", "image/png", 2048);
    drop([png, file("b.pdf", "application/pdf")]);
    expect(fixture.componentInstance.added).toHaveLength(2);
    expect(fixture.componentInstance.added[0]).toBe(png);
    expect(rows().length).toBe(2);
    const first = one(rows()[0] ?? el, ".name");
    expect(first.textContent).toBe("a.png");
    expect(one(rows()[0] ?? el, ".size").textContent).toBe("2.0 KB");
    expect(one(rows()[0] ?? el, "img").getAttribute("src")).toBe("blob:test-1");
    expect(rows()[1]?.querySelector("img")).toBeNull();
    expect(one(el, ".errors").getAttribute("aria-live")).toBe("polite");
  });

  it("rejects by type, size and count with typed errors", () => {
    const { fixture, drop, rows, el } = setup();
    drop([
      file("a.txt", "text/plain"),
      file("big.png", "image/png", 5001),
      file("1.png", "image/png"),
      file("2.png", "image/png"),
      file("3.png", "image/png"),
      file("4.png", "image/png"),
    ]);
    expect(fixture.componentInstance.rejections.map((r) => r.kind)).toEqual([
      DswFileErrorKind.Type,
      DswFileErrorKind.Size,
      DswFileErrorKind.Count,
    ]);
    expect(rows().length).toBe(3);
    const text = one(el, ".errors").textContent;
    expect(text).toContain("a.txt is not an accepted file type.");
    expect(text).toContain("big.png is larger than 4.9 KB.");
    expect(text).toContain("4.png was not added: at most 3 files.");
  });

  it("removes a file, emits it and revokes its preview", () => {
    const { fixture, drop, rows, flush } = setup();
    const png = file("a.png", "image/png");
    drop([png]);
    oneOf(
      rows()[0] ?? document.body,
      "button[aria-label]",
      HTMLButtonElement,
    ).click();
    flush();
    expect(rows().length).toBe(0);
    expect(fixture.componentInstance.gone[0]).toBe(png);
    expect(revoked).toEqual(["blob:test-1"]);
  });

  it("revokes remaining previews on destroy", () => {
    const { fixture, drop } = setup();
    drop([file("a.png", "image/png"), file("b.png", "image/png")]);
    fixture.destroy();
    expect(revoked.sort()).toEqual(["blob:test-1", "blob:test-2"]);
  });
});

describe("FileDropComponent states", () => {
  it("draws progress, done and failed with retry", () => {
    const { fixture, drop, rows, flush } = setup();
    const png = file("a.png", "image/png");
    drop([png]);
    const host = fixture.componentInstance;
    const row = () => rows()[0] ?? document.body;
    host.states.set(
      new Map([[png, { status: DswFileStatus.Uploading, progress: 40 }]]),
    );
    flush();
    expect(oneOf(row(), "progress", HTMLProgressElement).value).toBe(40);
    host.states.set(new Map([[png, { status: DswFileStatus.Done }]]));
    flush();
    expect(row().querySelector("progress")).toBeNull();
    expect(one(row(), ".ok").textContent).toContain("Uploaded");
    host.states.set(new Map([[png, { status: DswFileStatus.Failed }]]));
    flush();
    expect(one(row(), ".bad").textContent).toContain("Upload failed");
    oneOf(row(), "button:not([icon])", HTMLButtonElement).click();
    expect(host.retried[0]).toBe(png);
  });
});

describe("FileDropComponent upload port", () => {
  it("runs files through the port", () => {
    const stream = new Subject<number>();
    const { fixture, el } = bare({ upload: () => stream });
    dropFiles(el, [file("a.txt", "text/plain")]);
    stream.next(25);
    fixture.detectChanges();
    expect(oneOf(el, "progress", HTMLProgressElement).value).toBe(25);
    stream.complete();
    fixture.detectChanges();
    expect(el.querySelector(".ok")).not.toBeNull();
  });

  it("shows a failed port upload and retries it", () => {
    const streams: Subject<number>[] = [];
    const { fixture, el } = bare({
      upload: () => {
        const s = new Subject<number>();
        streams.push(s);
        return s;
      },
    });
    dropFiles(el, [file("a.txt", "text/plain")]);
    streams[0]?.error(new Error("x"));
    fixture.detectChanges();
    expect(el.querySelector(".bad")).not.toBeNull();
    oneOf(el, ".file button:not([icon])", HTMLButtonElement).click();
    fixture.detectChanges();
    expect(streams.length).toBe(2);
    expect(el.querySelector(".bad")).toBeNull();
  });
});

describe("FileDropComponent error list", () => {
  it("takes no gap of the column while empty and stays a live region", () => {
    const { el, drop } = setup();
    const list = one(el, ".errors");
    expect(list.getAttribute("aria-live")).toBe("polite");
    expect(getComputedStyle(list).display).not.toBe("none");
    expect(list.parentElement).toBe(one(el, ".zone").parentElement);
    expect(list.parentElement).not.toBe(one(el, "dsw-file-drop"));
    drop([file("a.txt", "text/plain")]);
    expect(one(el, ".errors")).toBe(list);
    expect(list.textContent).toContain("a.txt");
  });
});
