// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, ReactiveFormsModule, Validators } from "@angular/forms";
import {
  DswFieldErrorDirective,
  DswFieldHintDirective,
  FormFieldComponent,
} from "./form-field.component";
import { host } from "../../util/dom.testing";

@Component({
  imports: [
    ReactiveFormsModule,
    FormFieldComponent,
    DswFieldHintDirective,
    DswFieldErrorDirective,
  ],
  template: `
    <dsw-form-field [formControl]="token">
      <ng-template dswFieldHint>
        <span class="scopes" i18n="@@dsw.spec.slots.1">Scopes</span>
        <a class="link" href="#t" i18n="@@dsw.spec.slots.2">Docs</a>
      </ng-template>
      <ng-template dswFieldError>
        <span i18n="@@dsw.spec.slots.3">Missing scope</span>
        <a class="fix" href="#f" i18n="@@dsw.spec.slots.4">Fix</a>
      </ng-template>
    </dsw-form-field>
  `,
})
class SlotHost {
  readonly token = new FormControl("", {
    nonNullable: true,
    validators: [Validators.required],
  });
}

describe("FormFieldComponent hint and error slots", () => {
  it("renders hint markup under the field while the control is valid or untouched", async () => {
    const fixture = TestBed.createComponent(SlotHost);
    await fixture.whenStable();
    const el = host(fixture);
    expect(el.querySelector(".message:not(.error) .scopes")?.textContent).toBe(
      "Scopes",
    );
    expect(el.querySelector(".message:not(.error) a.link")).not.toBeNull();
    expect(el.querySelector(".message.error")).toBeNull();
  });

  it("swaps to the error markup once the control is invalid and touched", async () => {
    const fixture = TestBed.createComponent(SlotHost);
    await fixture.whenStable();
    const el = host(fixture);
    el.querySelector("input")?.dispatchEvent(new Event("blur"));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector(".message.error a.fix")).not.toBeNull();
    expect(el.querySelector(".message.error")?.textContent).toContain(
      "Missing scope",
    );
    expect(el.querySelector(".message:not(.error)")).toBeNull();
  });
});
