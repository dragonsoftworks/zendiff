// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-217-g6edcfa6a; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { FormFieldComponent } from "./form-field.component";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [ReactiveFormsModule, FormFieldComponent],
  template: `<dsw-form-field
    kind="textarea"
    [rows]="rows()"
    label="Note"
    i18n-label="@@dsw.form-field.spec.note"
    [formControl]="note"
  />`,
})
class Host {
  readonly rows = signal<number | string>(5);
  readonly note = new FormControl("one\ntwo", { nonNullable: true });
}

describe("FormFieldComponent textarea", () => {
  it("shows the form value with its line breaks and writes edits back", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const area = found(host(fixture), "textarea", HTMLTextAreaElement);
    expect(area.value).toBe("one\ntwo");

    area.value = "one\ntwo\nthree";
    area.dispatchEvent(new Event("input"));

    expect(fixture.componentInstance.note.value).toBe("one\ntwo\nthree");
  });

  it("shows five lines, or as many as rows says", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const area = found(host(fixture), "textarea", HTMLTextAreaElement);
    expect(area.rows).toBe(5);

    fixture.componentInstance.rows.set("2");
    await fixture.whenStable();
    expect(area.rows).toBe(2);
  });
});
