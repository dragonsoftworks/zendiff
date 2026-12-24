// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { DSW_FOCUS_RING } from "./focus-ring";

@Component({
  imports: [DSW_FOCUS_RING],
  template: `
    <a
      class="outer"
      dswFocusRing
      [attr.href]="href"
      [attr.aria-label]="label"
      >{{ label }}</a
    >
    <a
      class="inner"
      dswFocusRing
      inset
      [attr.href]="href"
      [attr.aria-label]="label"
      >{{ label }}</a
    >
  `,
})
class Host {
  readonly href = "/a";
  readonly label = "x";
}

async function classes(selector: string): Promise<DOMTokenList> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const link = fixture.debugElement.query(By.css(selector));
  return link.nativeElement.classList;
}

describe("DswFocusRing", () => {
  it("puts the ring class on the element", async () => {
    expect((await classes(".outer")).contains("dsw-focus-ring")).toBe(true);
    expect((await classes(".inner")).contains("dsw-focus-ring")).toBe(true);
  });

  it("marks only the inset variant as inset", async () => {
    expect((await classes(".outer")).contains("dsw-focus-ring-inset")).toBe(
      false,
    );
    expect((await classes(".inner")).contains("dsw-focus-ring-inset")).toBe(
      true,
    );
  });
});
