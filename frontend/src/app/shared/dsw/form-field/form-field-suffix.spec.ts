// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import {
  DswFieldSuffixDirective,
  FormFieldComponent,
} from "./form-field.component";
import { host } from "../../util/dom.testing";

@Component({
  imports: [ReactiveFormsModule, FormFieldComponent, DswFieldSuffixDirective],
  template: `
    <dsw-form-field
      [formControl]="token"
      [type]="shown() ? 'text' : 'password'"
    >
      <button
        dswFieldSuffix
        type="button"
        class="reveal"
        [attr.aria-label]="label"
        (click)="shown.set(!shown())"
      >
        <span i18n="@@dsw.spec.suffix.eye">eye</span>
      </button>
    </dsw-form-field>
    <dsw-form-field class="bare" [formControl]="token" />
  `,
})
class SuffixHost {
  readonly label = "Show";
  readonly shown = signal(false);
  readonly token = new FormControl("secret", { nonNullable: true });
}

describe("FormFieldComponent suffix slot", () => {
  it("projects the slot content into a matSuffix after the input and keeps it interactive", async () => {
    const fixture = TestBed.createComponent(SuffixHost);
    await fixture.whenStable();
    const el = host(fixture);
    const button = el.querySelector(".slot-suffix button.reveal");
    expect(button).not.toBeNull();
    expect(el.querySelector("input")?.type).toBe("password");
    button?.dispatchEvent(new Event("click"));
    fixture.detectChanges();
    expect(el.querySelector("input")?.type).toBe("text");
  });

  it("renders no suffix container when nothing is projected", async () => {
    const fixture = TestBed.createComponent(SuffixHost);
    await fixture.whenStable();
    const bare = fixture.nativeElement.querySelector(".bare");
    expect(bare.querySelector(".slot-suffix")).toBeNull();
  });
});
