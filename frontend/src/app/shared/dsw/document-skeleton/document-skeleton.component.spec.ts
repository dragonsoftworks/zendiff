// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-258-g327d808f; rerun bin/preset.
import { TestBed } from "@angular/core/testing";
import { DocumentSkeletonComponent } from "./document-skeleton.component";
import { host } from "../../util/dom.testing";

async function render(inputs: Record<string, unknown>): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(DocumentSkeletonComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  return host(fixture);
}

describe("DocumentSkeletonComponent", () => {
  it("draws the crumbs, title, subtitle and the asked lines of text", async () => {
    const el = await render({ lines: 6, crumbs: true });
    expect(el.querySelector("[aria-hidden=true]")).not.toBeNull();
    expect(el.querySelector(".crumbs .dsw-bar-short")).not.toBeNull();
    expect(el.querySelector(".title .title-block")).not.toBeNull();
    expect(el.querySelector(".dek-bar")).not.toBeNull();
    expect(el.querySelectorAll(".prose-skeleton .line").length).toBe(6);
    expect(el.querySelector(".line.dsw-bar-medium")).toBeNull();
  });

  it("draws text lines alone with a short last line, without top padding", async () => {
    const el = await render({ lines: 2, heading: false, shortLast: true });
    expect(el.querySelector(".crumbs")).toBeNull();
    expect(el.querySelector(".title-block")).toBeNull();
    expect(el.querySelector(".dek-bar")).toBeNull();
    expect(el.querySelector(".prose-skeleton.only")).not.toBeNull();
    const lines = [...el.querySelectorAll(".line")];
    expect(lines.length).toBe(2);
    expect(lines[0]?.classList.contains("dsw-bar-medium")).toBe(false);
    expect(lines[1]?.classList.contains("dsw-bar-medium")).toBe(true);
  });

  it("draws indented code lines beside a gutter when shape is code", async () => {
    const el = await render({ lines: 6, heading: false, shape: "code" });
    expect(el.querySelector(".prose-skeleton")).toBeNull();
    const lines = [...el.querySelectorAll(".code-skeleton .code-line")];
    expect(lines.length).toBe(6);
    for (const line of lines) {
      expect(line.querySelector(".gutter")).not.toBeNull();
      expect(line.querySelector(".code")).not.toBeNull();
    }
    expect(el.querySelectorAll(".code-line .indent-1").length).toBeGreaterThan(
      0,
    );
    expect(el.querySelectorAll(".code-line .indent-2").length).toBeGreaterThan(
      0,
    );
    expect(el.querySelector(".dsw-skeleton")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("draws two columns of code lines when split", async () => {
    const el = await render({
      lines: 3,
      heading: false,
      shape: "code",
      split: true,
    });
    expect(el.querySelector(".code-skeleton.split")).not.toBeNull();
    const columns = [...el.querySelectorAll(".code-column")];
    expect(columns.map((c) => c.querySelectorAll(".code-line").length)).toEqual(
      [3, 3],
    );
  });

  it("marks itself as a cover only when asked", async () => {
    expect((await render({ lines: 1 })).classList.contains("cover")).toBe(
      false,
    );
    const el = await render({ lines: 1, cover: true });
    expect(el.classList.contains("cover")).toBe(true);
  });

  it("hides its boxes from assistive technology instead of claiming to be busy", async () => {
    const box = (await render({ lines: 1 })).querySelector(".dsw-skeleton");
    expect(box?.getAttribute("aria-hidden")).toBe("true");
    expect(box?.hasAttribute("aria-busy")).toBe(false);
  });
});
