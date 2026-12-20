/** The text for an error code (message id `error.<code>`); the backend message is the fallback. */
export function errorText(code: string, message: string): string {
  switch (code) {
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
