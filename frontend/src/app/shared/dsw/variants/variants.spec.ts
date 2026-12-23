// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MatButtonModule } from "@angular/material/button";
import { MatButtonHarness } from "@angular/material/button/testing";
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { IconComponent } from "../icon/icon.component";
import { DSW_DENSE_MENU, DSW_VARIANTS, type DswDecisionTone } from "./variants";

@Component({
  imports: [DSW_VARIANTS, IconComponent, MatButtonModule, MatCheckboxModule],
  template: `
    <button mat-flat-button dswDanger class="danger" type="button">
      {{ label }}
    </button>
    <button
      mat-stroked-button
      [dswDecision]="tone()"
      class="decision"
      type="button"
    >
      {{ label }}
    </button>
    <button mat-stroked-button dswDecision class="plain" type="button">
      {{ label }}
    </button>
    <mat-checkbox dswCompact class="viewed"></mat-checkbox>
    <button mat-icon-button dswSmallIconButton class="copy" type="button">
      {{ label }}
    </button>
    <button mat-button dswBarButton class="bar-text" type="button">
      {{ label }}
    </button>
    <button mat-button dswCompactButton class="compact" type="button">
      {{ label }}
    </button>
    <button mat-button dswQuietButton class="quiet" type="button">
      <svg appIcon name="plus"></svg>{{ label }}
    </button>
    <button mat-icon-button dswBarButton class="bar-icon" type="button">
      {{ label }}
    </button>
  `,
})
class Host {
  readonly label = "x";
  readonly tone = signal<`${DswDecisionTone}`>("success");
}

async function render(): Promise<{
  classes: (selector: string) => string[];
  host: Host;
  button: (selector: string) => Promise<MatButtonHarness>;
  stable: () => Promise<void>;
}> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el: unknown = fixture.nativeElement;
  if (!(el instanceof HTMLElement)) throw new Error("no element");
  return {
    classes: (selector) => [...(el.querySelector(selector)?.classList ?? [])],
    host: fixture.componentInstance,
    button: (selector) =>
      TestbedHarnessEnvironment.loader(fixture).getHarness(
        MatButtonHarness.with({ selector }),
      ),
    stable: () => fixture.whenStable(),
  };
}

describe("DSW Material variants", () => {
  it("puts each variant's kit class and the control base on its Material element", async () => {
    const { classes } = await render();
    expect(classes(".danger")).toEqual(
      expect.arrayContaining(["dsw-control", "dsw-danger-button"]),
    );
    expect(classes(".viewed")).toContain("dsw-compact-checkbox");
    expect(classes(".viewed")).not.toContain("dsw-control");
    expect(classes(".copy")).toEqual(
      expect.arrayContaining(["dsw-control", "dsw-small-icon-button"]),
    );
  });

  it("gives a decision button its tone and keeps its own classes when the tone changes", async () => {
    const { button, classes, host, stable } = await render();
    expect(classes(".decision")).toEqual(
      expect.arrayContaining([
        "decision",
        "dsw-control",
        "dsw-decision-button",
        "dsw-decision-success",
      ]),
    );
    host.tone.set("danger");
    await stable();
    expect(classes(".decision")).toContain("dsw-decision-danger");
    expect(classes(".decision")).not.toContain("dsw-decision-success");
    expect(await (await button(".decision")).getAppearance()).toBe("outlined");
    expect(classes(".plain")).toEqual(
      expect.arrayContaining(["dsw-control", "dsw-decision-neutral"]),
    );
  });

  it("puts the control base and compact class on a compact text button", async () => {
    const { classes } = await render();
    expect(classes(".compact")).toEqual(
      expect.arrayContaining(["dsw-control", "dsw-compact-text-button"]),
    );
  });

  it("puts the control base and quiet class on a quiet text button", async () => {
    const { classes, button } = await render();
    expect(classes(".quiet")).toEqual(
      expect.arrayContaining(["dsw-control", "dsw-quiet-button"]),
    );
    expect(await (await button(".quiet")).getAppearance()).toBe("text");
  });

  it("names the dense menu class", () => {
    expect(DSW_DENSE_MENU).toBe("dsw-dense-menu");
  });

  it("tells a bar text button from a bar icon button, both on the control base", async () => {
    const { classes } = await render();
    expect(classes(".bar-text")).toEqual(
      expect.arrayContaining(["dsw-control", "dsw-bar-text-button"]),
    );
    expect(classes(".bar-text")).not.toContain("dsw-bar-icon-button");
    expect(classes(".bar-icon")).toEqual(
      expect.arrayContaining(["dsw-control", "dsw-bar-icon-button"]),
    );
    expect(classes(".bar-icon")).not.toContain("dsw-bar-text-button");
  });
});
