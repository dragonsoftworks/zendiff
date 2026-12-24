// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { By } from "@angular/platform-browser";
import { MatFormField } from "@angular/material/form-field";
import { MatSelect } from "@angular/material/select";
import { FormFieldComponent } from "./form-field.component";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [ReactiveFormsModule, FormFieldComponent],
  template: `
    <dsw-form-field
      class="select"
      [kind]="kind"
      [size]="size()"
      [inputId]="id"
      [formControl]="provider"
      [options]="options"
    />
  `,
})
class SelectHost {
  readonly kind = "select";
  readonly size = signal<"md" | "sm">("md");
  readonly id = "cf-provider";
  readonly provider = new FormControl("ado", { nonNullable: true });
  readonly options = [
    { value: "ado", label: "Azure DevOps" },
    { value: "gh", label: "GitHub" },
  ];
}

describe("FormFieldComponent select", () => {
  it("hosts a mat-select in an outline field and mirrors the form value", async () => {
    const fixture = TestBed.createComponent(SelectHost);
    await fixture.whenStable();
    const select = fixture.debugElement
      .query(By.directive(MatSelect))
      .injector.get(MatSelect);
    const field = fixture.debugElement
      .query(By.directive(MatFormField))
      .injector.get(MatFormField);
    expect(field.appearance).toBe("outline");
    expect(select.id).toBe("cf-provider");
    expect(select.value).toBe("ado");
    expect(fixture.nativeElement.querySelector("input")).toBeNull();
  });

  it("is a select at size sm too, with the size on the host", async () => {
    const fixture = TestBed.createComponent(SelectHost);
    fixture.componentInstance.size.set("sm");
    await fixture.whenStable();
    expect(fixture.debugElement.query(By.directive(MatSelect))).not.toBeNull();
    const field = found(host(fixture), ".select", HTMLElement);
    expect(field.dataset["dswSize"]).toBe("sm");
  });

  it("writes the picked option back to the form control", async () => {
    const fixture = TestBed.createComponent(SelectHost);
    await fixture.whenStable();
    const select = fixture.debugElement
      .query(By.directive(MatSelect))
      .injector.get(MatSelect);
    select.open();
    fixture.detectChanges();
    await fixture.whenStable();
    select.options.get(1)?.select();
    fixture.detectChanges();
    expect(fixture.componentInstance.provider.value).toBe("gh");
  });
});
