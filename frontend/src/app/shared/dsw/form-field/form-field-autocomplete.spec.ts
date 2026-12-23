// Copied from dsw-guidelines presets/angular @ v1.0.0-901-gaa37226; do not edit, rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { By } from "@angular/platform-browser";
import { MatAutocompleteTrigger } from "@angular/material/autocomplete";
import { MatFormField } from "@angular/material/form-field";
import { FormFieldComponent } from "./form-field.component";

@Component({
  imports: [ReactiveFormsModule, FormFieldComponent],
  template: `
    <dsw-form-field
      [kind]="kind"
      [subscriptSizing]="sizing"
      [formControl]="project"
      [options]="options"
      (focused)="focusCount = focusCount + 1"
    />
  `,
})
class AutocompleteHost {
  readonly kind = "autocomplete";
  readonly sizing = "fixed";
  focusCount = 0;
  readonly project = new FormControl("", { nonNullable: true });
  readonly options = [
    { value: "Harbor", label: "Harbor" },
    { value: "Portal", label: "Portal" },
  ];
}

describe("FormFieldComponent autocomplete", () => {
  it("binds the input to a mat-autocomplete with fixed subscript sizing", async () => {
    const fixture = TestBed.createComponent(AutocompleteHost);
    await fixture.whenStable();
    const trigger = fixture.debugElement
      .query(By.directive(MatAutocompleteTrigger))
      .injector.get(MatAutocompleteTrigger);
    const field = fixture.debugElement
      .query(By.directive(MatFormField))
      .injector.get(MatFormField);
    expect(trigger.autocomplete).toBeDefined();
    expect(field.subscriptSizing).toBe("fixed");
  });

  it("writes typed text and picked options to the form, and emits focused", async () => {
    const fixture = TestBed.createComponent(AutocompleteHost);
    await fixture.whenStable();
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector("input");
    input.dispatchEvent(new Event("focus"));
    input.value = "Har";
    input.dispatchEvent(new Event("input"));
    expect(fixture.componentInstance.focusCount).toBe(1);
    expect(fixture.componentInstance.project.value).toBe("Har");
    const trigger = fixture.debugElement
      .query(By.directive(MatAutocompleteTrigger))
      .injector.get(MatAutocompleteTrigger);
    trigger.openPanel();
    fixture.detectChanges();
    await fixture.whenStable();
    trigger.autocomplete.options.get(1)?.select();
    fixture.detectChanges();
    expect(fixture.componentInstance.project.value).toBe("Portal");
  });
});
