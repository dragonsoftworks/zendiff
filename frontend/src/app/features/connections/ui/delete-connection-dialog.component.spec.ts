import { InteractivityChecker } from "@angular/cdk/a11y";
import { ApplicationRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { firstValueFrom } from "rxjs";
import { DeleteConnectionDialogComponent } from "./delete-connection-dialog.component";

// jsdom has no layout, so CDK's InteractivityChecker otherwise treats visible buttons as unfocusable.
function openDialog(name = "Contoso / Platform") {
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
    ],
  });
  const ref = TestBed.inject(MatDialog).open(DeleteConnectionDialogComponent, {
    data: { name },
    enterAnimationDuration: 0,
    exitAnimationDuration: 0,
  });
  TestBed.tick();
  return { ref, result: firstValueFrom(ref.afterClosed()) };
}

describe("DeleteConnectionDialogComponent", () => {
  afterEach(() => TestBed.inject(MatDialog).closeAll());

  it("shows the connection name and focuses Cancel initially", async () => {
    const { ref } = openDialog("Acme / Core");
    await firstValueFrom(ref.afterOpened());
    await TestBed.inject(ApplicationRef).whenStable();
    const container = document.querySelector("mat-dialog-container");
    expect(container?.querySelector("h2")?.textContent?.trim()).toBe(
      "Delete “Acme / Core”?",
    );
    const cancel = container?.querySelector(
      "button.cancel",
    ) as HTMLButtonElement;
    expect(document.activeElement).toBe(cancel);
    ref.close(false);
    await firstValueFrom(ref.afterClosed());
  });

  it("closes with true when Delete is clicked", async () => {
    const { result } = openDialog();
    (document.querySelector("button.delete") as HTMLButtonElement).click();
    expect(await result).toBe(true);
  });

  it("closes with false when Cancel is clicked", async () => {
    const { result } = openDialog();
    (document.querySelector("button.cancel") as HTMLButtonElement).click();
    expect(await result).toBe(false);
  });
});
