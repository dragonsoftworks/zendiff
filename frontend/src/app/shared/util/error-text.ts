/** The text for a module error code (message id `error.<code>`). */
function moduleErrorText(code: string): string | undefined {
  switch (code) {
    case "connections.keychain-unavailable":
      return $localize`:@@error.connections.keychain-unavailable:The system keychain is unavailable, and ZenDiff stores tokens only there.`;
    case "connections.not-found":
      return $localize`:@@error.connections.not-found:The connection or project was not found.`;
    case "connections.throttled":
      return $localize`:@@error.connections.throttled:The provider is rate limiting requests.`;
    case "connections.token-changed":
      return $localize`:@@error.connections.token-changed:Enter the token again when you change the server or provider.`;
    case "connections.token-required":
      return $localize`:@@error.connections.token-required:Enter the token.`;
    case "connections.unauthorized":
      return $localize`:@@error.connections.unauthorized:The token was rejected. It may be mistyped, expired or revoked.`;
    case "connections.unavailable":
      return $localize`:@@error.connections.unavailable:Can't reach the server right now.`;
    case "connections.unknown-provider":
      return $localize`:@@error.connections.unknown-provider:Choose a supported provider.`;
    case "review.decision-unsupported":
      return $localize`:@@error.review.decision-unsupported:This provider does not support that decision.`;
    case "review.invalid-anchor":
      return $localize`:@@error.review.invalid-anchor:A comment cannot be placed there.`;
    case "review.invalid-draft-key":
      return $localize`:@@error.review.invalid-draft-key:This draft could not be saved.`;
    case "review.thread-status-unsupported":
      return $localize`:@@error.review.thread-status-unsupported:This provider does not support that thread status.`;
    case "review.item-not-found":
      return $localize`:@@error.review.item-not-found:This pull request, thread or file no longer exists.`;
    case "review.not-found":
      return $localize`:@@error.review.not-found:No active connection or project was found.`;
    case "review.throttled":
      return $localize`:@@error.review.throttled:The provider is rate limiting requests.`;
    case "review.unauthorized":
      return $localize`:@@error.review.unauthorized:The token was rejected. It may have expired or been revoked.`;
    case "review.unavailable":
      return $localize`:@@error.review.unavailable:Can't reach the provider right now.`;
    default:
      return undefined;
  }
}

/** The text for a core error code. */
function commonErrorText(code: string): string | undefined {
  switch (code) {
    case "auth.unauthenticated":
      return $localize`:@@error.auth.unauthenticated:Please start the app again.`;
    case "client.throttled":
      return $localize`:@@error.client.throttled:Too many error reports, try again later.`;
    case "edit.conflict":
      return $localize`:@@error.edit.conflict:Someone else changed this. Reload to see it.`;
    case "network.unreachable":
      return $localize`:@@error.network.unreachable:Can't reach the local backend.`;
    case "paging.bad-sort":
      return $localize`:@@error.paging.bad-sort:This sort order is not available.`;
    case "validation.min":
      return $localize`:@@error.validation.min:The value is too small.`;
    case "validation.max":
      return $localize`:@@error.validation.max:The value is too large.`;
    case "upload.too-large":
      return $localize`:@@error.upload.too-large:The file is too large.`;
    case "validation.not-blank":
      return $localize`:@@error.validation.not-blank:This field is required.`;
    case "validation.not-null":
      return $localize`:@@error.validation.not-null:This field is required.`;
    case "validation.pattern":
      return $localize`:@@error.validation.pattern:The format is not allowed.`;
    case "validation.size":
      return $localize`:@@error.validation.size:The length is not allowed.`;
    default:
      return undefined;
  }
}

function scopedErrorText(
  code: string,
  scopes: string | undefined,
): string | undefined {
  switch (code) {
    case "connections.forbidden":
      return scopes === undefined
        ? $localize`:@@error.connections.forbidden:The token lacks the required permission scope.`
        : $localize`:@@error.connections.forbidden.scopes:The token lacks ${scopes}:scopes:.`;
    case "review.forbidden":
      return scopes === undefined
        ? $localize`:@@error.review.forbidden:The token lacks permission to read pull requests.`
        : $localize`:@@error.review.forbidden.scopes:The token lacks ${scopes}:scopes:.`;
    default:
      return undefined;
  }
}

export function errorText(
  code: string,
  message: string,
  requiredScopes?: readonly string[],
): string {
  const scopes =
    requiredScopes && requiredScopes.length > 0
      ? requiredScopes.join(", ")
      : undefined;
  // The backend message is the fallback.
  return (
    scopedErrorText(code, scopes) ??
    moduleErrorText(code) ??
    commonErrorText(code) ??
    message
  );
}
