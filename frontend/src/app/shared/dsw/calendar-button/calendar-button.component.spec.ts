// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { MatCalendarHarness } from "@angular/material/datepicker/testing";
import { DSW_FORM_FIELD } from "../form-field/form-field.component";
import { CalendarButtonComponent } from "./calendar-button.component";
import { formatIsoDate, parseIsoDate } from "./iso-date";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [ReactiveFormsModule, DSW_FORM_FIELD, CalendarButtonComponent],
  template: `
    <dsw-form-field
      type="date"
      [label]="label"
      [readOnly]="readOnly()"
      [formControl]="date"
    >
      <dsw-calendar-button dswFieldSuffix [min]="min()" [max]="max()" />
    </dsw-form-field>
  `,
})
class Host {
  readonly label = "Review date";
  readonly date = new FormControl("2026-03-14", { nonNullable: true });
  readonly readOnly = signal(false);
  readonly min = signal("");
  readonly max = signal("");
}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = host(fixture);
  const button = found(el, "dsw-calendar-button button", HTMLButtonElement);
  const input = found(el, "input", HTMLInputElement);
  const loader = TestbedHarnessEnvironment.documentRootLoader(fixture);
  const panel = (): Element | null => document.querySelector("dsw-popover");
  const open = async (): Promise<void> => {
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const calendar = (): Promise<MatCalendarHarness> =>
    loader.getHarness(MatCalendarHarness);
  const pick = async (day: string): Promise<void> => {
    await (await calendar()).selectCell({ text: day });
    await fixture.whenStable();
  };
  return { fixture, button, input, panel, open, calendar, pick };
}

beforeEach(() => {
  // jsdom has no layout: the CDK focus trap only sees elements with geometry.
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(10);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  document.querySelector(".cdk-overlay-container")?.remove();
});

describe("CalendarButton", () => {
  it("is a named button that opens the calendar on the field's day, focused", async () => {
    const { button, panel, open, calendar } = await render();
    expect(button.getAttribute("aria-label")).toBe("Open calendar");
    expect(panel()).toBeNull();
    // The calendar moves the focus a timer after it renders.
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    await open();
    await vi.advanceTimersByTimeAsync(0);
    vi.useRealTimers();
    expect(panel()).not.toBeNull();
    const [selected] = await (await calendar()).getCells({ selected: true });
    expect(await selected?.getText()).toBe("14");
    expect(document.activeElement?.textContent?.trim()).toBe("14");
  });

  it("sets the picked day as typing does, closes and focuses the field", async () => {
    const { fixture, input, panel, open, pick } = await render();
    const { date } = fixture.componentInstance;
    const changes: string[] = [];
    date.valueChanges.subscribe((value) => changes.push(value));
    await open();
    await pick("20");
    expect(date.value).toBe("2026-03-20");
    expect(changes).toEqual(["2026-03-20"]);
    expect(input.value).toBe("2026-03-20");
    expect(date.touched).toBe(true);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it("closes when the chosen day is picked again", async () => {
    const { fixture, input, panel, open, pick } = await render();
    await open();
    await pick("14");
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(input);
    expect(fixture.componentInstance.date.value).toBe("2026-03-14");
  });

  it("offers only the days from min to max", async () => {
    const { fixture, open, calendar } = await render();
    fixture.componentInstance.min.set("2026-03-10");
    fixture.componentInstance.max.set("2026-03-16");
    await open();
    const enabled = await (await calendar()).getCells({ disabled: false });
    const days = await Promise.all(enabled.map((cell) => cell.getText()));
    expect(days).toEqual(["10", "11", "12", "13", "14", "15", "16"]);
  });

  it.each(["Pacific/Kiritimati", "Pacific/Pago_Pago"])(
    "keeps the picked day in %s",
    async (zone) => {
      vi.stubEnv("TZ", zone);
      expect(new Date(2026, 2, 20).getTimezoneOffset()).not.toBe(0);
      const { fixture, open, pick } = await render();
      await open();
      await pick("20");
      expect(fixture.componentInstance.date.value).toBe("2026-03-20");
    },
  );

  it("does not open for a disabled field", async () => {
    const { fixture, button, panel, open } = await render();
    fixture.componentInstance.date.disable();
    await fixture.whenStable();
    expect(button.getAttribute("aria-disabled")).toBe("true");
    await open();
    expect(panel()).toBeNull();
  });

  it("does not open for a read-only field", async () => {
    const { fixture, button, panel, open } = await render();
    fixture.componentInstance.readOnly.set(true);
    await fixture.whenStable();
    expect(button.getAttribute("aria-disabled")).toBe("true");
    await open();
    expect(panel()).toBeNull();
  });
});

describe("ISO dates", () => {
  it("reads and writes the local day, and refuses what is not one", () => {
    const date = parseIsoDate("0099-02-28");
    expect(date?.getFullYear()).toBe(99);
    expect(date && formatIsoDate(date)).toBe("0099-02-28");
    for (const text of ["", "2026-02-31", "14.03.2026", "2026-3-4"])
      expect(parseIsoDate(text)).toBeNull();
  });
});
