import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import type {
  ConnectionResponse,
  ProviderResponse,
} from "../data/connections.facade";
import {
  CredentialKind,
  MarkdownFlavor,
  ProviderKind,
} from "../data/connections.facade";

/** Provider capabilities with every optional feature off. */
export function capabilities(
  credentialKinds: CredentialKind[],
): ProviderResponse["capabilities"] {
  const value = {
    credentialKinds,
    decisionOptions: [],
    markdownFlavor: MarkdownFlavor.COMMONMARK,
    multiLineAnchor: false,
    reactions: false,
    reviewerFilter: false,
    stagedReviews: false,
    suggestions: false,
    threadStatus: false,
  };
  return value;
}

/** A fresh "Git Host" provider that authenticates with a personal access token. */
export function gitProviderResponse(
  guide: Partial<ProviderResponse["guide"]> = {},
): ProviderResponse {
  const value = {
    kind: ProviderKind.azure_devops,
    displayName: "Git Host",
    capabilities: capabilities([CredentialKind.PERSONAL_ACCESS_TOKEN]),
    guide: {
      serverUrlExamples: ["https://git.example.com/org"],
      tokenPageUrlTemplate: "{serverUrl}/settings/tokens",
      requiredScopes: ["Repo (Read & Write)"],
      ...guide,
    },
  };
  return value;
}

/** A fresh saved connection; override any field. */
export function savedConnection(
  overrides: Partial<ConnectionResponse> = {},
): ConnectionResponse {
  const value = {
    id: "c1",
    name: "Acme / Core",
    providerKind: ProviderKind.azure_devops,
    serverUrl: "https://git.example.com/acme",
    project: "Core",
    secretSet: true,
    active: true,
    ...overrides,
  };
  return value;
}

/** The fixture's root element as an HTMLElement. */
export function hostElement(fixture: ComponentFixture<unknown>): HTMLElement {
  const native: unknown = fixture.nativeElement;
  if (!(native instanceof HTMLElement)) {
    throw new Error("Fixture root is not an HTMLElement");
  }
  return native;
}

/** Runs change detection until the form page has settled. */
export async function settleForm(
  fixture: ComponentFixture<unknown>,
): Promise<void> {
  for (let pass = 0; pass < 3; pass++) {
    TestBed.tick();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
  }
}

/** Types into the input matching `sel`. */
export function typeIn(el: HTMLElement, sel: string, val: string): void {
  const input = el.querySelector<HTMLInputElement>(sel)!;
  input.value = val;
  input.dispatchEvent(new Event("input"));
}

/** Whitespace-normalised text of `tag` inside the form field holding `#id`. */
export function fieldText(el: HTMLElement, id: string, tag: string): string {
  return (
    el.querySelector(`#${id}`)?.closest("mat-form-field")?.querySelector(tag)
      ?.textContent ?? ""
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** The validation error text of the field `#id`. */
export const errorOf = (el: HTMLElement, id: string): string =>
  fieldText(el, id, "mat-error");
