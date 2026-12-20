import { TestBed } from "@angular/core/testing";
import { Component } from "@angular/core";
import { LogoMark } from "./logo-mark.component";

@Component({ imports: [LogoMark], template: `<svg appLogoMark></svg>` })
class Host {}

describe("LogoMark", () => {
  it("is hidden from assistive tech and draws both halves", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const svg: SVGElement = fixture.nativeElement.querySelector("svg");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("viewBox")).toBe("170 170 684 684");
    expect(svg.querySelectorAll("use").length).toBe(2);
    expect(svg.querySelector("#zd-logo-half")).not.toBeNull();
  });
});
