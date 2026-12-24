// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, viewChildren } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { FormFieldComponent } from "./form-field.component";
import { host } from "../../util/dom.testing";

@Component({
  imports: [ReactiveFormsModule, FormFieldComponent],
  template: `
    <dsw-form-field class="md" [formControl]="value" />
    <dsw-form-field class="sm" size="sm" [formControl]="value" />
    <dsw-form-field
      class="auto"
      [kind]="auto"
      [formControl]="value"
      [options]="[{ value: 'a', label: 'A' }]"
    />
    <dsw-form-field
      class="select"
      [kind]="choose"
      [formControl]="value"
      [options]="[{ value: 'a', label: 'A' }]"
    />
  `,
})
class Host {
  readonly auto = "autocomplete";
  readonly choose = "select";
  readonly value = new FormControl("", { nonNullable: true });
  readonly fields = viewChildren(FormFieldComponent);
}

describe("FormFieldComponent control", () => {
  it("exposes the native input of text and autocomplete fields in both sizes and null for select", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = host(fixture);
    const [md, sm, auto, select] = fixture.componentInstance
      .fields()
      .map((field) => field.control());
    expect(md).toBe(el.querySelector(".md input"));
    expect(sm).toBe(el.querySelector(".sm input"));
    expect(auto).toBe(el.querySelector(".auto input"));
    expect(md).toBeInstanceOf(HTMLInputElement);
    expect(select).toBeNull();
  });

  it("is the element whose value an anchored overlay edits", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    fixture.detectChanges();
    const input = fixture.componentInstance.fields()[0]?.control();
    if (!input) throw new Error("no control");
    input.setRangeText("hello", 0, 0, "end");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(fixture.componentInstance.value.value).toBe("hello");
  });
});
