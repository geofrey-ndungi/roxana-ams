import { flushSync } from "react-dom";

// Fades the whole page from how it was to how "change" makes it, where the browser can
export function fade(change) {
  if (!document.startViewTransition) {
    change();
    return;
  }
  // A second press cuts the first fade short, which is fine
  document.startViewTransition(() => flushSync(change)).ready.catch(() => {});
}
