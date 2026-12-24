// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Platform } from "@angular/cdk/platform";
import { TestBed } from "@angular/core/testing";
import { Meta } from "@angular/platform-browser";
import { DswFocusZoom } from "./focus-zoom";

describe("DswFocusZoom", () => {
  const viewport = "width=device-width, initial-scale=1";

  function content(ios: boolean): string | undefined {
    TestBed.configureTestingModule({
      providers: [{ provide: Platform, useValue: { IOS: ios } }],
    });
    const meta = TestBed.inject(Meta);
    meta.updateTag({ name: "viewport", content: viewport });
    TestBed.inject(DswFocusZoom);
    return meta.getTag('name="viewport"')?.content;
  }

  it("stops the zoom on focus on iOS", () => {
    expect(content(true)).toBe(`${viewport}, maximum-scale=1`);
  });

  it("leaves the page's zoom alone elsewhere", () => {
    expect(content(false)).toBe(viewport);
  });
});
