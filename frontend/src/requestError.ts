const connectionGuidance = 'Failed to fetch. Check Connection and try again.';

/** Add action context to browser network errors without hiding server or validation errors. */
export function requestError(cause: unknown, action: string): string {
  if (!(cause instanceof Error)) return action;
  if (cause.name !== 'AbortError' && /^(?:Failed to fetch\.?|Load failed|NetworkError when attempting to fetch resource\.?|Network request failed|fetch failed)$/i.test(cause.message.trim())) {
    return `${action} ${connectionGuidance}`;
  }
  return cause.message;
}
