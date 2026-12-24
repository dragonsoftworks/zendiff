// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { DswLinkKind, LinkDirective } from "./link";

@Component({
  imports: [LinkDirective],
  template: `
    <a class="inline" dswLink href="/a" [textContent]="label"></a>
    <a
      class="quiet"
      dswLink
      [kind]="quietKind"
      href="/b"
      [textContent]="label"
    ></a>
    <a
      class="bound"
      dswLink
      [kind]="kind()"
      href="/c"
      [textContent]="label"
    ></a>
  `,
})
class Host {
  protected readonly label = "link";
  protected readonly quietKind: `${DswLinkKind}` = "quiet";
  readonly kind = signal<`${DswLinkKind}`>("inline");
}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const classes = (selector: string): DOMTokenList =>
    fixture.debugElement.query(By.css(selector)).nativeElement.classList;
  return { fixture, classes };
}

describe("dswLink", () => {
  it("is inline by default", async () => {
    const { classes } = await render();
    expect(classes(".inline")).toContain("dsw-link");
    expect(classes(".inline")).not.toContain("dsw-link-quiet");
  });

  it("is quiet when asked", async () => {
    const { classes } = await render();
    expect(classes(".quiet")).toContain("dsw-link-quiet");
  });

  it("follows a bound kind", async () => {
    const { fixture, classes } = await render();
    expect(classes(".bound")).not.toContain("dsw-link-quiet");
    fixture.componentInstance.kind.set("quiet");
    await fixture.whenStable();
    expect(classes(".bound")).toContain("dsw-link-quiet");
  });

  it("has only the inline and quiet kinds", () => {
    expect(Object.values(DswLinkKind)).toEqual(["inline", "quiet"]);
  });
});
