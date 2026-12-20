import { TestBed } from "@angular/core/testing";
import { ShortcutSheetDialogComponent } from "./shortcut-sheet-dialog.component";

describe("ShortcutSheetDialogComponent", () => {
  it("lists every key the inbox handles, including paging and jump keys", () => {
    const fixture = TestBed.createComponent(ShortcutSheetDialogComponent);
    fixture.detectChanges();
    const keys = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll("dt"),
    ).map((dt) => dt.textContent?.trim());
    expect(keys).toContain("PgUp / PgDn");
    expect(keys).toContain("Home / End");
  });
});
