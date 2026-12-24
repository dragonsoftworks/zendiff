// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DSW_FORM } from "./form";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [DSW_FORM],
  template: `
    <form dswForm>
      <dsw-form-group i18n-heading="@@test.form.1" heading="Social links">
        <input dswInput aria-label="Website" i18n-aria-label="@@test.form.2" />
      </dsw-form-group>
      <div dswFormActions></div>
    </form>
  `,
})
class Host {}

async function render(): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  return host(fixture);
}

describe("DSW_FORM", () => {
  it("marks the form and its actions row", async () => {
    const el = await render();
    expect(found(el, "form", HTMLFormElement).classList).toContain("dsw-form");
    expect(found(el, "[dswFormActions]", HTMLElement).classList).toContain(
      "dsw-form-actions",
    );
  });

  it("groups fields in a fieldset named by an eyebrow legend", async () => {
    const el = await render();
    const fieldset = found(el, "fieldset", HTMLFieldSetElement);
    const legend = found(el, "fieldset > legend:first-child", HTMLElement);
    expect(legend.textContent.trim()).toBe("Social links");
    expect(legend.classList).toContain("dsw-eyebrow");
    expect(fieldset.querySelector("input")).not.toBeNull();
  });
});
