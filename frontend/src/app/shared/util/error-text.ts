/** The text for an error code (message id `error.<code>`); the backend message is the fallback. */
export function errorText(code: string, message: string): string {
  switch (code) {
    case "connections.forbidden":
      return $localize`:@@error.connections.forbidden:The token lacks the required permission scope.`;
    case "connections.keychain-unavailable":
      return $localize`:@@error.connections.keychain-unavailable:The system keychain is unavailable, and ZenDiff stores tokens only there.`;
    case "connections.not-found":
      return $localize`:@@error.connections.not-found:The connection or project was not found.`;
    case "connections.throttled":
      return $localize`:@@error.connections.throttled:Rate limited by provider.`;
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
    case "edit.conflict":
      return $localize`:@@error.edit.conflict:Changed by someone else, reload.`;
    case "network.unreachable":
      return $localize`:@@error.network.unreachable:The local backend is not reachable.`;
    case "review.forbidden":
      return $localize`:@@error.review.forbidden:The token lacks permission to read pull requests.`;
    case "review.not-found":
      return $localize`:@@error.review.not-found:No active connection or project was found.`;
    case "review.throttled":
      return $localize`:@@error.review.throttled:Rate limited by provider.`;
    case "review.unauthorized":
      return $localize`:@@error.review.unauthorized:The token was rejected. It may have expired or been revoked.`;
    case "review.unavailable":
      return $localize`:@@error.review.unavailable:Can't reach the provider right now.`;
    case "validation.not-blank":
      return $localize`:@@error.validation.not-blank:This field is required.`;
    case "validation.not-null":
      return $localize`:@@error.validation.not-null:This field is required.`;
    case "validation.size":
      return $localize`:@@error.validation.size:The length is not allowed.`;
    default:
      return message;
  }
}
