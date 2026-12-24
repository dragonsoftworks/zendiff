// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-23-g1c591ae1; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { By } from "@angular/platform-browser";
import { MatFormField } from "@angular/material/form-field";
import { DswInputDirective, FormFieldComponent } from "./form-field.component";
import { element, found } from "../../util/dom.testing";

@Component({
  imports: [DswInputDirective],
  template: `
    <input dswInput class="plain" />
    <input dswInput trailing class="trailing" />
  `,
})
class InputHost {}

@Component({
  imports: [ReactiveFormsModule, FormFieldComponent],
  template: `
    <dsw-form-field
      class="md"
      [formControl]="md"
      [label]="labelText"
      [placeholder]="urlPlaceholder"
      [hint]="urlHint"
      [error]="urlError"
      prefixIcon="search"
      suffixIcon="check"
      clearable
      (cleared)="cleared = cleared + 1"
    />
    <dsw-form-field
      class="sm"
      size="sm"
      [formControl]="sm"
      [placeholder]="filesPlaceholder"
      [hint]="filesHint"
      [error]="filesError"
      prefixIcon="search"
      clearable
      (cleared)="cleared = cleared + 1"
    />
    <dsw-form-field
      class="disabled-sm"
      size="sm"
      [formControl]="disabledSm"
      [placeholder]="disabledPlaceholder"
    />
    <dsw-form-field
      class="plain-md"
      [formControl]="disabledMd"
      [placeholder]="disabledPlaceholder"
    />
    <dsw-form-field
      class="readonly"
      [formControl]="readonly"
      [readOnly]="true"
    />
    <dsw-form-field class="bare" [formControl]="bare" />
  `,
})
class Host {
  readonly md = new FormControl("https://example.test", {
    nonNullable: true,
    validators: [Validators.required],
  });
  readonly sm = new FormControl("component", { nonNullable: true });
  readonly disabledSm = new FormControl(
    { value: "", disabled: true },
    { nonNullable: true },
  );
  readonly disabledMd = new FormControl(
    { value: "", disabled: true },
    { nonNullable: true },
  );
  readonly readonly = new FormControl("read only", { nonNullable: true });
  readonly bare = new FormControl("", { nonNullable: true });
  readonly labelText = "Server URL";
  readonly urlPlaceholder = "https://example.test";
  readonly urlHint = "On-premises URL";
  readonly urlError = "Enter the server URL.";
  readonly filesPlaceholder = "Filter files";
  readonly filesHint = "Use -term to exclude";
  readonly filesError = "Enter a filter.";
  readonly disabledPlaceholder = "Disabled";
  cleared = 0;
}

interface Rendered {
  fixture: ComponentFixture<Host>;
  el: HTMLElement;
  host: Host;
  stable: () => Promise<void>;
}

async function render(): Promise<Rendered> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  fixture.detectChanges();
  const el = element(fixture.nativeElement);
  return {
    fixture,
    el,
    host: fixture.componentInstance,
    stable: async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    },
  };
}

function inputIn(el: HTMLElement, selector: string): HTMLInputElement {
  const input = found(el, `${selector} input`, HTMLInputElement);
  return input;
}

describe("DswInputDirective", () => {
  it("marks the plain input and reserves the trailing padding only when trailing is set", async () => {
    const fixture = TestBed.createComponent(InputHost);
    await fixture.whenStable();
    const el = element(fixture.nativeElement);
    const plain = el.querySelector("input.plain");
    const trailing = el.querySelector("input.trailing");
    expect(plain?.classList.contains("dsw-input")).toBe(true);
    expect(plain?.classList.contains("dsw-input-trailing")).toBe(false);
    expect(trailing?.classList.contains("dsw-input")).toBe(true);
    expect(trailing?.classList.contains("dsw-input-trailing")).toBe(true);
  });
});

describe("FormFieldComponent md rendering", () => {
  it("uses an outline MatFormField with dynamic subscript sizing", async () => {
    const { fixture } = await render();
    const field = fixture.debugElement
      .query(By.css(".md"))
      .query(By.directive(MatFormField))
      .injector.get(MatFormField);
    expect(field.appearance).toBe("outline");
    expect(field.subscriptSizing).toBe("dynamic");
  });

  it("renders label, hint, prefix and suffix slots and the clear button", async () => {
    const { el } = await render();
    const md = found(el, ".md", HTMLElement);
    expect(md.querySelector(".label")?.textContent?.trim()).toBe("Server URL");
    expect(md.querySelector(".message:not(.error)")?.textContent?.trim()).toBe(
      "On-premises URL",
    );
    expect(md.querySelector(".message.error")).toBeNull();
    expect(md.querySelector("svg.field-prefix[matPrefix]")).not.toBeNull();
    expect(md.querySelector("[matSuffix] svg.suffix")).not.toBeNull();
    expect(md.querySelector("[matSuffix] button.clear")).not.toBeNull();
  });
});

describe("FormFieldComponent label and message", () => {
  it("names and describes the input by the lines above and under it", async () => {
    const { el } = await render();
    const input = inputIn(el, ".md");
    const label = found(el, ".md .label", HTMLLabelElement);
    const messages = found(el, ".md .messages", HTMLElement);
    expect(label.htmlFor).toBe(input.id);
    expect(input.getAttribute("aria-describedby")).toContain(messages.id);
  });
});

describe("FormFieldComponent native attributes", () => {
  it("puts name, inputmode and maxlength on the input", async () => {
    const fixture = TestBed.createComponent(FormFieldComponent);
    fixture.componentRef.setInput("name", "code");
    fixture.componentRef.setInput("inputmode", "numeric");
    fixture.componentRef.setInput("maxlength", 6);
    await fixture.whenStable();
    const input = found(
      element(fixture.nativeElement),
      "input",
      HTMLInputElement,
    );
    expect(input.name).toBe("code");
    expect(input.inputMode).toBe("numeric");
    expect(input.maxLength).toBe(6);
  });
});

describe("FormFieldComponent focus", () => {
  it("selects the text when asked, so typing replaces it", async () => {
    const fixture = TestBed.createComponent(FormFieldComponent);
    fixture.componentInstance.writeValue("https://example.test");
    await fixture.whenStable();
    const input = found(
      element(fixture.nativeElement),
      "input",
      HTMLInputElement,
    );
    fixture.componentInstance.focus(true);
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("https://example.test".length);
  });
});

describe("FormFieldComponent md form behaviour", () => {
  it("writes the form value into the input and yields input and blur changes", async () => {
    const { el, host, stable } = await render();
    const input = inputIn(el, ".md");
    expect(input.value).toBe("https://example.test");
    input.value = "https://next.test";
    input.dispatchEvent(new Event("input"));
    expect(host.md.value).toBe("https://next.test");
    expect(host.md.touched).toBe(false);
    input.dispatchEvent(new Event("blur"));
    await stable();
    expect(host.md.touched).toBe(true);
  });

  it("clears the value, emits cleared and returns focus to the input", async () => {
    const { el, host, stable } = await render();
    const button = el.querySelector<HTMLButtonElement>(".md button.clear");
    if (!button) throw new Error("no clear button");
    button.click();
    await stable();
    expect(host.md.value).toBe("");
    expect(host.cleared).toBe(1);
    expect(inputIn(el, ".md").value).toBe("");
    expect(document.activeElement).toBe(inputIn(el, ".md"));
  });

  it("shows the error only once the control is invalid and touched", async () => {
    const { el, host, stable } = await render();
    host.md.setValue("");
    host.md.markAsUntouched();
    await stable();
    const field = found(el, ".md", HTMLElement);
    expect(field.textContent).not.toContain("Enter the server URL.");
    expect(field.querySelector(".message.error")).toBeNull();
    inputIn(el, ".md").dispatchEvent(new Event("blur"));
    await stable();
    expect(host.md.touched).toBe(true);
    expect(field.textContent).toContain("Enter the server URL.");
    expect(field.querySelector(".message.error")?.textContent?.trim()).toBe(
      "Enter the server URL.",
    );
  });

  it("reflects form disabled state and readonly", async () => {
    const { el, host, stable } = await render();
    expect(inputIn(el, ".plain-md").disabled).toBe(true);
    host.bare.disable();
    await stable();
    expect(inputIn(el, ".bare").disabled).toBe(true);
    expect(inputIn(el, ".readonly").readOnly).toBe(true);
  });
});

describe("FormFieldComponent sm", () => {
  it("is the same Material field as md, with the size on the host", async () => {
    const { el } = await render();
    const sm = found(el, ".sm", HTMLElement);
    expect(sm.dataset["dswSize"]).toBe("sm");
    expect(found(el, ".md", HTMLElement).dataset["dswSize"]).toBeUndefined();
    expect(sm.querySelector("mat-form-field")).not.toBeNull();
    expect(sm.querySelector("svg.field-prefix[matPrefix]")).not.toBeNull();
    expect(sm.querySelector("button.clear")).not.toBeNull();
    expect(sm.querySelector(".message:not(.error)")?.textContent?.trim()).toBe(
      "Use -term to exclude",
    );
  });

  it("focuses the input when its box is clicked beside the frame", async () => {
    const { el } = await render();
    found(el, ".sm .box", HTMLElement).click();
    expect(document.activeElement).toBe(inputIn(el, ".sm"));
  });

  it("clears, emits cleared and focuses the input", async () => {
    const { el, host, stable } = await render();
    const button = el.querySelector<HTMLButtonElement>(".sm button.clear");
    if (!button) throw new Error("no clear button");
    button.click();
    await stable();
    expect(host.sm.value).toBe("");
    expect(host.cleared).toBe(1);
    expect(button.isConnected).toBe(false);
    expect(document.activeElement).toBe(inputIn(el, ".sm"));
  });

  it("switches the hint to the error when invalid and touched", async () => {
    const { el, host, stable } = await render();
    host.sm.setValidators([Validators.required]);
    host.sm.setValue("");
    host.sm.markAsUntouched();
    await stable();
    const sm = found(el, ".sm", HTMLElement);
    expect(sm.querySelector(".message:not(.error)")?.textContent?.trim()).toBe(
      "Use -term to exclude",
    );
    inputIn(el, ".sm").dispatchEvent(new Event("blur"));
    await stable();
    expect(sm.querySelector(".message.error")?.textContent?.trim()).toBe(
      "Enter a filter.",
    );
  });

  it("keeps disabled form state on the sm input and hides the clear button", async () => {
    const { el, stable } = await render();
    expect(inputIn(el, ".disabled-sm").disabled).toBe(true);
    expect(el.querySelector(".disabled-sm button.clear")).toBeNull();
    expect(el.querySelector(".sm button.clear")).not.toBeNull();
    await stable();
  });
});

describe("FormFieldComponent touched and submitted error state", () => {
  it("shows no error before touch or submit, in both sizes", async () => {
    const { el, host, stable } = await render();
    host.md.setValue("");
    host.md.markAsUntouched();
    host.sm.setValidators([Validators.required]);
    host.sm.setValue("");
    host.sm.markAsUntouched();
    await stable();
    expect(el.querySelector(".md .message.error")).toBeNull();
    const sm = el.querySelector(".sm");
    expect(sm?.querySelector(".message.error")).toBeNull();
    expect(inputIn(el, ".sm").getAttribute("aria-invalid")).not.toBe("true");
  });

  it("shows the md error after markAllAsTouched on an empty required field", async () => {
    const { el, host, stable } = await render();
    host.md.setValue("");
    host.md.markAsUntouched();
    await stable();
    host.md.markAsTouched();
    await stable();
    expect(el.querySelector(".md .message.error")?.textContent?.trim()).toBe(
      "Enter the server URL.",
    );
  });

  it("shows the sm error and aria attributes after markAllAsTouched", async () => {
    const { el, host, stable } = await render();
    host.sm.setValidators([Validators.required]);
    host.sm.setValue("");
    host.sm.markAsUntouched();
    await stable();
    const input = inputIn(el, ".sm");
    expect(input.getAttribute("aria-invalid")).not.toBe("true");
    const hintId = input.getAttribute("aria-describedby");
    expect(hintId).toBeTruthy();
    expect(el.querySelector(`#${hintId}`)?.textContent?.trim()).toBe(
      "Use -term to exclude",
    );
    host.sm.markAllAsTouched();
    await stable();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const id = input.getAttribute("aria-describedby");
    expect(id).toBeTruthy();
    expect(el.querySelector(`#${id}`)?.textContent?.trim()).toBe(
      "Enter a filter.",
    );
  });
});

const required = (): FormControl<string> =>
  new FormControl("", { nonNullable: true, validators: [Validators.required] });

@Component({
  imports: [ReactiveFormsModule, FormFieldComponent],
  template: `
    <form [formGroup]="group">
      <dsw-form-field class="a" formControlName="a" [error]="needA" />
      <dsw-form-field class="b" size="sm" formControlName="b" [error]="needB" />
    </form>
  `,
})
class GroupHost {
  readonly group = new FormGroup({ a: required(), b: required() });
  readonly needA = "Need a.";
  readonly needB = "Need b.";
}

async function renderGroup(): Promise<{
  host: GroupHost;
  el: HTMLElement;
  stable: () => Promise<void>;
}> {
  const fixture = TestBed.createComponent(GroupHost);
  const stable = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await stable();
  return { host: fixture.componentInstance, el: fixture.nativeElement, stable };
}

const textOf = (el: HTMLElement, selector: string): string | undefined =>
  el.querySelector(selector)?.textContent?.trim();

describe("FormFieldComponent parent form events", () => {
  it("shows the error in both sizes after markAllAsTouched on the parent group", async () => {
    const { host, el, stable } = await renderGroup();
    expect(el.querySelector(".a .message.error")).toBeNull();
    expect(el.querySelector(".b .message.error")).toBeNull();
    host.group.markAllAsTouched();
    await stable();
    expect(textOf(el, ".a .message.error")).toBe("Need a.");
    expect(textOf(el, ".b .message.error")).toBe("Need b.");
    expect(inputIn(el, ".b").getAttribute("aria-invalid")).toBe("true");
  });

  it("shows the error after the parent form is submitted without touching, and clears it on reset", async () => {
    const { host, el, stable } = await renderGroup();
    expect(el.querySelector(".a .message.error")).toBeNull();
    el.querySelector("form")?.dispatchEvent(new Event("submit"));
    await stable();
    expect(textOf(el, ".a .message.error")).toBe("Need a.");
    el.querySelector("form")?.dispatchEvent(new Event("reset"));
    await stable();
    expect(el.querySelector(".a .message.error")).toBeNull();
    expect(host.group.touched).toBe(false);
  });
});
