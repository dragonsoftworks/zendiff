// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { DswThemeChoice } from "./theme-switch.component";
import {
  isDswThemeChoice,
  ThemeSwitchComponent,
} from "./theme-switch.component";
import { element, found } from "../../util/dom.testing";

@Component({
  imports: [ThemeSwitchComponent],
  template: `<dsw-theme-switch [(choice)]="choice" [disabled]="disabled()" />`,
})
class Host {
  readonly choice = signal<`${DswThemeChoice}`>("system");
  readonly disabled = signal(false);
}

async function render(): Promise<{
  el: HTMLElement;
  host: Host;
  stable: () => Promise<void>;
}> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = element(fixture.nativeElement);
  return {
    el,
    host: fixture.componentInstance,
    stable: () => fixture.whenStable(),
  };
}

function button(el: HTMLElement, name: string): HTMLButtonElement {
  return found(el, `button.${name}`, HTMLButtonElement);
}

const PRESSED: readonly (readonly [
  `${DswThemeChoice}`,
  `${DswThemeChoice}`,
  `${DswThemeChoice}`,
])[] = [
  ["system", "light", "dark"],
  ["light", "system", "dark"],
  ["dark", "system", "light"],
];

describe("ThemeSwitchComponent", () => {
  it("shows three labelled items with icons and a group label", async () => {
    const { el } = await render();
    expect(el.querySelectorAll("button")).toHaveLength(3);
    expect(el.querySelectorAll("svg")).toHaveLength(3);
    expect(
      el.querySelector("dsw-button-group")?.getAttribute("aria-label"),
    ).toBe("Theme");
    expect(button(el, "system").textContent).toContain("System");
    expect(button(el, "light").textContent).toContain("Light");
    expect(button(el, "dark").textContent).toContain("Dark");
  });

  it.each(PRESSED)(
    "marks only %s as pressed",
    async (chosen, other1, other2) => {
      const { el, host, stable } = await render();
      host.choice.set(chosen);
      await stable();
      expect(button(el, chosen).getAttribute("aria-pressed")).toBe("true");
      expect(button(el, other1).getAttribute("aria-pressed")).toBe("false");
      expect(button(el, other2).getAttribute("aria-pressed")).toBe("false");
    },
  );

  it("writes the clicked item back to the choice", async () => {
    const { el, host, stable } = await render();
    button(el, "dark").click();
    await stable();
    expect(host.choice()).toBe("dark");
    button(el, "light").click();
    await stable();
    expect(host.choice()).toBe("light");
  });

  it("ignores clicks while disabled", async () => {
    const { el, host, stable } = await render();
    host.disabled.set(true);
    await stable();
    button(el, "dark").click();
    await stable();
    expect(host.choice()).toBe("system");
  });

  it("knows its three choices", () => {
    expect(isDswThemeChoice("light")).toBe(true);
    expect(isDswThemeChoice("auto")).toBe(false);
    expect(isDswThemeChoice(null)).toBe(false);
  });
});
