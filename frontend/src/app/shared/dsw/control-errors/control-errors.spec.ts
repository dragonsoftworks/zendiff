// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { TestBed } from "@angular/core/testing";
import { FormControl, Validators } from "@angular/forms";
import { controlErrors } from "./control-errors";

describe("controlErrors", () => {
  it("starts from the control's errors and follows validation changes", () => {
    const control = new FormControl("", {
      nonNullable: true,
      validators: [Validators.required],
    });
    const errors = TestBed.runInInjectionContext(() => controlErrors(control));

    expect(errors()).toEqual({ required: true });

    control.setValue("Acme");
    expect(errors()).toBeNull();

    control.setValue("");
    expect(errors()).toEqual({ required: true });
  });

  it("follows server errors set on the control", () => {
    const control = new FormControl("taken", { nonNullable: true });
    const errors = TestBed.runInInjectionContext(() => controlErrors(control));

    expect(errors()).toBeNull();

    control.setErrors({ server: "Already in use." });
    expect(errors()).toEqual({ server: "Already in use." });
  });
});
