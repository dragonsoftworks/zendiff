// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { EmptyStateComponent } from "./empty-state.component";
import { host } from "../../util/dom.testing";

@Component({
  imports: [EmptyStateComponent],
  template: `
    <dsw-empty-state
      class="full"
      icon="file"
      title="No files yet"
      i18n-title="@@dsw.empty-state.spec.title"
      ><ng-container i18n="@@dsw.empty-state.spec.text"
        >Files you add show up here.</ng-container
      >
      <button
        dswEmptyStateAction
        type="button"
        class="act"
        i18n="@@dsw.empty-state.spec.add"
      >
        Add
      </button>
    </dsw-empty-state>
    <dsw-empty-state
      class="bare"
      title="Nothing"
      i18n-title="@@dsw.empty-state.spec.bare-title"
    />
  `,
})
class Host {}

async function renderState(
  inputs: Record<string, unknown>,
): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(EmptyStateComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  return host(fixture);
}

describe("EmptyStateComponent", () => {
  it("shows the icon, title, text and action", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = host(fixture).querySelector(".full");
    expect(el?.querySelector("svg")).not.toBeNull();
    expect(el?.querySelector(".title")?.textContent).toBe("No files yet");
    expect(el?.querySelector(".text")?.textContent).toContain(
      "Files you add show up here.",
    );
    expect(el?.querySelector(".action .act")?.textContent?.trim()).toBe("Add");
    expect(el?.querySelector(".text .act")).toBeNull();
  });

  it("without icon and text shows only the title", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = host(fixture).querySelector(".bare");
    expect(el?.querySelector("svg")).toBeNull();
    expect(el?.querySelector(".title")?.textContent).toBe("Nothing");
    expect(el?.querySelector(".action .act")).toBeNull();
  });

  it("renders no title element without a title", async () => {
    const el = await renderState({ icon: "file" });
    expect(el.querySelector(".title")).toBeNull();
  });

  it.each(["success", "warning", "danger"])(
    "tone %s sets its class",
    async (tone) => {
      const el = await renderState({ icon: "file", tone });
      expect(el.classList.contains(`dsw-empty-state-${tone}`)).toBe(true);
    },
  );

  it("neutral sets no tone class", async () => {
    const el = await renderState({ icon: "file" });
    expect(el.className).not.toMatch(
      /dsw-empty-state-(success|warning|danger)/,
    );
  });
});
