// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DSW_TAG, DswTagTone } from "./tag.component";
import { element } from "../../util/dom.testing";

@Component({
  imports: [DSW_TAG],
  template: `
    <dsw-tag class="static" [tone]="tone()">{{ label }}</dsw-tag>
    <dsw-tag class="plain">{{ label }}</dsw-tag>
    <button
      dswTag
      type="button"
      class="click"
      (click)="clicks.set(clicks() + 1)"
    >
      {{ label }}
    </button>
    <button dswTag="success" type="button" class="attr">{{ label }}</button>
    <button dswTag="success" [tone]="tone()" type="button" class="tone">
      {{ label }}
    </button>
    <a dswTag href="/repos/harbor-api" class="anchor">{{ label }}</a>
  `,
})
class Host {
  readonly label = "harbor-api";
  readonly tone = signal<`${DswTagTone}` | "">("");
  readonly clicks = signal(0);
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

const TONES: readonly (readonly [DswTagTone, string])[] = [
  [DswTagTone.Accent, "accent"],
  [DswTagTone.Success, "success"],
  [DswTagTone.Warning, "warning"],
  [DswTagTone.Danger, "danger"],
  [DswTagTone.Neutral, "neutral"],
];

describe("DswTagComponent (static)", () => {
  it("is a default accent tag with the kit class and content", async () => {
    const { el } = await render();
    const tag = el.querySelector("dsw-tag.plain");
    expect(tag?.textContent).toBe("harbor-api");
    expect(tag?.classList.contains("dsw-tag")).toBe(true);
    expect(tag?.classList.contains("dsw-tag-accent")).toBe(true);
    expect(tag?.classList.contains("dsw-tag-button")).toBe(false);
  });

  it("a status badge is a neutral tag with its text", async () => {
    const { el, host, stable } = await render();
    host.tone.set(DswTagTone.Neutral);
    await stable();
    const tag = el.querySelector("dsw-tag.static");
    expect(tag?.textContent).toBe("harbor-api");
    expect(tag?.classList.contains("dsw-tag-neutral")).toBe(true);
    expect(tag?.classList.contains("dsw-tag-accent")).toBe(false);
  });

  it.each(TONES)("takes tone %s", async (tone, cls) => {
    const { el, host, stable } = await render();
    host.tone.set(tone);
    await stable();
    const tag = el.querySelector("dsw-tag.static");
    expect(tag?.classList.contains(`dsw-tag-${cls}`)).toBe(true);
    for (const [other] of TONES) {
      if (other !== tone) {
        expect(tag?.classList.contains(`dsw-tag-${other}`)).toBe(false);
      }
    }
  });
});

describe("DswTagButtonComponent (clickable)", () => {
  it("is a button tag that keeps native click behaviour", async () => {
    const { el, host } = await render();
    const button = el.querySelector<HTMLButtonElement>("button.click");
    if (!button) throw new Error("no button");
    expect(button.classList.contains("dsw-tag")).toBe(true);
    expect(button.classList.contains("dsw-tag-button")).toBe(true);
    expect(button.classList.contains("dsw-tag-accent")).toBe(true);
    button.click();
    expect(host.clicks()).toBe(1);
  });

  it("takes a tone from the attribute value", async () => {
    const { el } = await render();
    expect(
      el.querySelector("button.attr")?.classList.contains("dsw-tag-success"),
    ).toBe(true);
    expect(
      el.querySelector("button.attr")?.classList.contains("dsw-tag-accent"),
    ).toBe(false);
  });

  it("takes a tone from the input and prefers it over the attribute", async () => {
    const { el, host, stable } = await render();
    host.tone.set(DswTagTone.Danger);
    await stable();
    expect(
      el.querySelector("button.tone")?.classList.contains("dsw-tag-danger"),
    ).toBe(true);
    for (const [other] of TONES) {
      if (other !== DswTagTone.Danger) {
        expect(
          el
            .querySelector("button.tone")
            ?.classList.contains(`dsw-tag-${other}`),
        ).toBe(false);
      }
    }
  });

  it("works on an anchor", async () => {
    const { el } = await render();
    const anchor = el.querySelector("a.anchor");
    expect(anchor?.classList.contains("dsw-tag-button")).toBe(true);
    expect(anchor?.classList.contains("dsw-tag-accent")).toBe(true);
  });
});

describe("DswTagButtonComponent (hit area)", () => {
  it("a clickable tag has an invisible hit area, a static tag has none", async () => {
    const { el } = await render();
    const button = el.querySelector<HTMLButtonElement>("button.click");
    const chip = el.querySelector<HTMLElement>("dsw-tag.static");
    if (!button || !chip) throw new Error("no tags");
    const hit = getComputedStyle(button, "::after");
    expect(hit.content).toBe('""');
    expect(hit.position).toBe("absolute");
    expect(getComputedStyle(chip, "::after").content).not.toBe('""');
  });
});
