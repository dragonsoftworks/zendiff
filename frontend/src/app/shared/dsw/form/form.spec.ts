// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { DSW_FORM_FIELD } from "../form-field/form-field.component";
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

@Component({
  imports: [DSW_FORM, DSW_FORM_FIELD, ReactiveFormsModule],
  template: `
    <form dswForm [formGroup]="form">
      <dsw-form-field formControlName="note" [label]="label" />
      <fieldset formGroupName="address">
        <input dswInput formControlName="city" class="city" />
        <dsw-form-field formControlName="street" [label]="label" />
      </fieldset>
      <input dswInput formControlName="code" class="code" />
      <button type="submit" class="send">{{ label }}</button>
    </form>
  `,
})
class Refused {
  readonly label = "x";
  readonly form = new FormGroup({
    note: new FormControl("n", {
      nonNullable: true,
      validators: Validators.required,
    }),
    address: new FormGroup({
      city: new FormControl("Athens", { nonNullable: true }),
      street: new FormControl("", {
        nonNullable: true,
        validators: Validators.required,
      }),
    }),
    code: new FormControl("", {
      nonNullable: true,
      validators: Validators.required,
    }),
  });
}

describe("DSW_FORM refused submit", () => {
  async function renderRefused(street = "", code = "") {
    const fixture = TestBed.createComponent(Refused);
    const { form } = fixture.componentInstance;
    form.patchValue({ address: { street }, code });
    await fixture.whenStable();
    const el = host(fixture);
    document.body.append(el);
    const send = found(el, ".send", HTMLButtonElement);
    const submit = async () => {
      send.focus();
      send.click();
      await fixture.whenStable();
    };
    const streetInput = found(
      el,
      "fieldset dsw-form-field input",
      HTMLInputElement,
    );
    const city = found(el, ".city", HTMLInputElement);
    const codeInput = found(el, ".code", HTMLInputElement);
    return { fixture, form, send, submit, streetInput, city, codeInput };
  }

  afterEach(() => {
    document.body.replaceChildren();
  });

  it("focuses the first invalid field in DOM order", async () => {
    const { submit, streetInput } = await renderRefused();
    await submit();
    expect(document.activeElement).toBe(streetInput);
  });

  it("leaves focus where it is when the form is sent", async () => {
    const { submit, send } = await renderRefused("a", "b");
    await submit();
    expect(document.activeElement).toBe(send);
  });

  it("focuses the field a later answer refuses", async () => {
    const { fixture, form, submit, codeInput } = await renderRefused("a", "b");
    await submit();
    form.controls.code.setErrors({ server: "taken" });
    await fixture.whenStable();
    expect(document.activeElement).toBe(codeInput);
  });

  it("does not move a user who has moved on in the form", async () => {
    const { fixture, form, submit, city } = await renderRefused("a", "b");
    await submit();
    city.focus();
    form.controls.code.setErrors({ server: "taken" });
    await fixture.whenStable();
    expect(document.activeElement).toBe(city);
  });

  it("does not move a user who has edited since", async () => {
    const { fixture, form, submit, send } = await renderRefused("a", "b");
    await submit();
    form.controls.code.setValue("");
    await fixture.whenStable();
    expect(document.activeElement).toBe(send);
  });
});
