// Without a connection a request fails at once, and pressing "Try again" would seem
// to do nothing. Wait for this before showing that it failed again.
export const retryPause = (retryKey) =>
  new Promise((resolve) => setTimeout(resolve, retryKey ? 500 : 0));
