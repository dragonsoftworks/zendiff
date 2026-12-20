import type { Signal } from "@angular/core";
import { computed } from "@angular/core";
import type { ProviderGuide } from "../data/connections.facade";
import {
  defaultName,
  formatScopes,
  tokenPageUrl,
} from "../data/connection-form.model";

/** The form values the hints read. */
interface HintValues {
  serverUrl?: string | null;
  project?: string | null;
}

/** Provider-guide driven texts and links around the form fields. */
export function providerHints(
  values: Signal<HintValues>,
  guide: Signal<ProviderGuide | undefined>,
) {
  const urlPlaceholder = computed(() => guide()?.serverUrlExamples[0] ?? "");
  const urlHint = computed(() => {
    const example = guide()?.serverUrlExamples[1]?.trim();
    return example
      ? $localize`:@@connections.form.url.hint:On-premises, e.g. ${example}:example:`
      : "";
  });
  const tokenScopesHint = computed(() => {
    const scopes = formatScopes(guide()?.requiredScopes);
    return scopes
      ? $localize`:@@connections.form.token.hint.add:Needs ${scopes}:scopes:.`
      : "";
  });
  const tokenUrl = computed(() =>
    tokenPageUrl(values().serverUrl ?? "", guide()?.tokenPageUrlTemplate),
  );
  const namePlaceholder = computed(
    () =>
      defaultName(values().serverUrl ?? "", values().project ?? "") ||
      $localize`:@@connections.form.name.placeholder:Organization / Project`,
  );
  return {
    urlPlaceholder,
    urlHint,
    tokenScopesHint,
    tokenUrl,
    namePlaceholder,
  };
}
