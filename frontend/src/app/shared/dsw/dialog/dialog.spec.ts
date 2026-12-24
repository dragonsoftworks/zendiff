// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { InteractivityChecker } from "@angular/cdk/a11y";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { MATERIAL_ANIMATIONS } from "@angular/material/core";
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogRef,
} from "@angular/material/dialog";
import { firstValueFrom } from "rxjs";
import { ButtonDirective } from "../button/button";
import {
  DSW_DIALOG,
  type DswConfirmOptions,
  DswConfirm,
  DswConfirmKind,
  DswDialog,
} from "./dialog";
import { host } from "../../util/dom.testing";

interface DemoData {
  readonly title: string;
  readonly message: string;
}

@Component({
  imports: [ButtonDirective, DSW_DIALOG],
  template: `
    <h2 dswDialogTitle>{{ data.title }}</h2>
    <div dswDialogContent>{{ data.message }}</div>
    <div dswDialogActions>
      <button
        dswButton="quiet"
        size="md"
        class="cancel"
        type="button"
        i18n="@@dsw.dialog.spec.cancel"
        (click)="close(false)"
      >
        Cancel
      </button>
      <button
        dswButton
        size="md"
        class="save"
        type="button"
        i18n="@@dsw.dialog.spec.save"
        (click)="close(true)"
      >
        Save
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class DemoDialogComponent {
  protected readonly data = inject<DemoData>(MAT_DIALOG_DATA);
  private readonly ref =
    inject<MatDialogRef<DemoDialogComponent, boolean>>(MatDialogRef);

  protected close(result: boolean): void {
    this.ref.close(result);
  }
}

@Component({ template: "" })
class Host {}

async function render(): Promise<ComponentFixture<Host>> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  return fixture;
}

function dialogRegion(): HTMLElement | null {
  return document.querySelector<HTMLElement>("mat-dialog-container");
}

function escape(target: Element | null): void {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true });
  Object.defineProperty(event, "keyCode", { get: () => 27 });
  (target ?? document.body).dispatchEvent(event);
}

async function settle(fixture: ComponentFixture<Host>): Promise<void> {
  fixture.detectChanges();
  TestBed.tick();
  fixture.detectChanges();
  await fixture.whenStable();
  TestBed.tick();
  fixture.detectChanges();
  await fixture.whenStable();
}

function dangerOptions(kind: `${DswConfirmKind}`): DswConfirmOptions {
  return {
    title: "Delete “northwind-eng / Harbor Platform”?",
    message: "Its token is removed from the keychain.",
    confirmLabel: "Delete",
    kind,
  };
}

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: InteractivityChecker,
        useValue: {
          isDisabled: (el: Element) => el.hasAttribute("disabled"),
          isVisible: () => true,
          isTabbable: (el: Element) => !el.hasAttribute("disabled"),
          isFocusable: (el: Element) => !el.hasAttribute("disabled"),
        },
      },
      {
        provide: MATERIAL_ANIMATIONS,
        useValue: { animationsDisabled: true },
      },
    ],
  });
});

afterEach(() => {
  TestBed.inject(MatDialog).closeAll();
  document.querySelector(".cdk-overlay-container")?.remove();
});

describe("DswDialog", () => {
  it("opens a component with data, title, content and kit action slots", async () => {
    const fixture = await render();
    const ref = TestBed.inject(DswDialog).open<DemoDialogComponent, boolean>(
      DemoDialogComponent,
      { title: "Edit connection", message: "Save it." },
    );
    const closed = firstValueFrom(ref.afterClosed());
    await settle(fixture);
    const region = dialogRegion();
    expect(region).not.toBeNull();
    const title = region?.querySelector("h2");
    expect(title?.textContent).toBe("Edit connection");
    expect(title?.id).toBeTruthy();
    expect(region?.getAttribute("aria-labelledby")).toBe(title?.id);
    expect(region?.textContent).toContain("Save it.");
    const actions = region?.querySelector(".dsw-dialog-actions");
    expect(actions?.querySelectorAll("button.dsw-button")).toHaveLength(2);
    const save = actions?.querySelector<HTMLButtonElement>(".save");
    expect(save?.classList.contains("dsw-button-primary")).toBe(true);
    save?.click();
    await settle(fixture);
    expect(await closed).toBe(true);
    expect(dialogRegion()).toBeNull();
  });

  it("closes on Escape and on the backdrop", async () => {
    const fixture = await render();
    const dialog = TestBed.inject(DswDialog);
    const first = dialog.open<DemoDialogComponent>(DemoDialogComponent, {
      title: "One",
      message: "Body",
    });
    const firstClosed = firstValueFrom(first.afterClosed());
    await settle(fixture);
    escape(document.querySelector(".cdk-overlay-pane"));
    await settle(fixture);
    expect(await firstClosed).toBeUndefined();
    expect(dialogRegion()).toBeNull();

    const second = dialog.open<DemoDialogComponent>(DemoDialogComponent, {
      title: "Two",
      message: "Body",
    });
    const secondClosed = firstValueFrom(second.afterClosed());
    await settle(fixture);
    document.querySelector<HTMLElement>(".cdk-overlay-backdrop")?.click();
    await settle(fixture);
    expect(await secondClosed).toBeUndefined();
    expect(dialogRegion()).toBeNull();
  });
});

@Component({
  imports: [DSW_DIALOG],
  template: `
    <div class="plain" dswDialogActions></div>
    <div class="centred" dswDialogActions justify="center"></div>
  `,
})
class JustifyHost {}

describe("dswDialogActions", () => {
  it("adds a justify class only away from the end", async () => {
    const fixture = TestBed.createComponent(JustifyHost);
    await fixture.whenStable();
    const root = host(fixture);
    expect(root.querySelector(".plain")?.className).not.toContain("justify");
    expect(root.querySelector(".centred")?.classList).toContain(
      "dsw-dialog-actions-justify-center",
    );
  });
});

describe("DswConfirm danger", () => {
  it("asks with kit actions and focuses Cancel", async () => {
    const fixture = await render();
    const result = TestBed.inject(DswConfirm).ask(
      dangerOptions(DswConfirmKind.Danger),
    );
    await settle(fixture);
    const region = dialogRegion();
    expect(region?.querySelector("h2")?.textContent).toContain("Delete");
    expect(region?.textContent).toContain(
      "Its token is removed from the keychain.",
    );
    const confirm = region?.querySelector<HTMLButtonElement>(".confirm");
    const cancel = region?.querySelector<HTMLButtonElement>(".cancel");
    expect(confirm?.textContent?.trim()).toBe("Delete");
    expect(confirm?.classList.contains("dsw-button-danger")).toBe(true);
    expect(cancel?.textContent?.trim()).toBe("Cancel");
    expect(cancel?.classList.contains("dsw-button-quiet")).toBe(true);
    expect(cancel?.classList.contains("dsw-button-accent")).toBe(true);
    expect(document.activeElement).toBe(cancel);
    cancel?.click();
    await settle(fixture);
    expect(await result).toBe(false);
  });

  it("resolves true when the danger confirm is chosen", async () => {
    const fixture = await render();
    const result = TestBed.inject(DswConfirm).ask(
      dangerOptions(DswConfirmKind.Danger),
    );
    await settle(fixture);
    dialogRegion()?.querySelector<HTMLButtonElement>(".confirm")?.click();
    await settle(fixture);
    expect(await result).toBe(true);
    expect(dialogRegion()).toBeNull();
  });
});

describe("DswConfirm primary and dismissal", () => {
  it("asks a primary confirm and resolves false on Cancel", async () => {
    const fixture = await render();
    const result = TestBed.inject(DswConfirm).ask({
      title: "Save changes?",
      message: "Apply them now?",
      confirmLabel: "Save",
      kind: DswConfirmKind.Primary,
    });
    await settle(fixture);
    const confirm =
      dialogRegion()?.querySelector<HTMLButtonElement>(".confirm");
    expect(confirm?.classList.contains("dsw-button-primary")).toBe(true);
    dialogRegion()?.querySelector<HTMLButtonElement>(".cancel")?.click();
    await settle(fixture);
    expect(await result).toBe(false);
    expect(dialogRegion()).toBeNull();
  });

  it("resolves false on Escape and on the backdrop", async () => {
    const fixture = await render();
    const confirm = TestBed.inject(DswConfirm);
    const escaped = confirm.ask(dangerOptions(DswConfirmKind.Danger));
    await settle(fixture);
    escape(document.querySelector(".cdk-overlay-pane"));
    await settle(fixture);
    expect(await escaped).toBe(false);
    expect(dialogRegion()).toBeNull();

    const backdrop = confirm.ask(dangerOptions(DswConfirmKind.Danger));
    await settle(fixture);
    document.querySelector<HTMLElement>(".cdk-overlay-backdrop")?.click();
    await settle(fixture);
    expect(await backdrop).toBe(false);
    expect(dialogRegion()).toBeNull();
  });
});

describe("DswConfirm order and focus", () => {
  it.each([
    [DswConfirmKind.Danger, ".cancel"],
    [DswConfirmKind.Primary, ".confirm"],
  ])(
    "puts Cancel first and focuses the answer a %s ask starts from",
    async (kind, focused) => {
      const fixture = await render();
      const result = TestBed.inject(DswConfirm).ask(dangerOptions(kind));
      await settle(fixture);
      const buttons = [
        ...(dialogRegion()?.querySelectorAll(".dsw-dialog-actions button") ??
          []),
      ];
      expect(buttons.map((b) => b.textContent?.trim())).toEqual([
        "Cancel",
        "Delete",
      ]);
      expect(document.activeElement).toBe(
        dialogRegion()?.querySelector(focused),
      );
      TestBed.inject(MatDialog).closeAll();
      await settle(fixture);
      expect(await result).toBe(false);
    },
  );
});

describe("DswDialog options", () => {
  it("takes its width from a size token and stays open when closing is off", async () => {
    const fixture = await render();
    const ref = TestBed.inject(DswDialog).open<DemoDialogComponent>(
      DemoDialogComponent,
      { title: "Wide", message: "Body" },
      { width: "--app-editor-width", disableClose: true },
    );
    await settle(fixture);
    const pane = document.querySelector<HTMLElement>(".cdk-overlay-pane");
    expect(pane?.style.width).toBe("var(--app-editor-width)");
    escape(pane);
    document.querySelector<HTMLElement>(".cdk-overlay-backdrop")?.click();
    await settle(fixture);
    expect(dialogRegion()).not.toBeNull();
    ref.close();
    await settle(fixture);
    expect(dialogRegion()).toBeNull();
  });
});
