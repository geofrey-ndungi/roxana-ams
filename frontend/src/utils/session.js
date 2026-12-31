// The login session: the two tokens, and when the person last did something.
// It is all in localStorage, so every open tab shares one session.

import { API_URL } from "../api/url";

const ACCESS = "access_token";
const REFRESH = "refresh_token";
const LAST_ACTIVE = "last_active";

// Someone who does nothing for this long is logged out
export const IDLE_LIMIT = 15 * 60 * 1000;

// The warning shows for this long first (layout/IdleWarning.jsx)
export const WARN_BEFORE = 60 * 1000;

const CHECK_EVERY = 1000;
const SAVE_EVERY = 5 * 1000;
const ACTIVITY = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];

// The server takes this device off the list of signed in devices, so its tokens
// stop working. Nobody waits for it: "keepalive" lets it finish if the page closes.
function tellServer(refresh) {
  if (!refresh) return;
  fetch(`${API_URL}/logout/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
    keepalive: true,
  }).catch(() => {});
}

export function startSession({ access, refresh }) {
  // Signing in again without signing out first
  tellServer(localStorage.getItem(REFRESH));
  localStorage.setItem(ACCESS, access);
  localStorage.setItem(REFRESH, refresh);
  localStorage.setItem(LAST_ACTIVE, String(Date.now()));
}

export function endSession() {
  tellServer(localStorage.getItem(REFRESH));
  localStorage.removeItem(ACCESS);
  localStorage.removeItem(REFRESH);
}

export function hasSession() {
  return Boolean(localStorage.getItem(ACCESS));
}

// Milliseconds until the person is logged out, if they keep doing nothing
export function timeLeft() {
  const lastActive = Number(localStorage.getItem(LAST_ACTIVE));
  return lastActive > 0 ? lastActive + IDLE_LIMIT - Date.now() : IDLE_LIMIT;
}

export function isIdle() {
  return timeLeft() <= 0;
}

// Ends the session and tells App.jsx, which opens the login page
// detail: { reason }, the server's word for why, like "password_changed"
export function expireSession(detail) {
  // Several requests can fail together. The first one said why.
  if (!hasSession()) return;
  // Without LAST_ACTIVE, other tabs know this was a timeout and not Log out
  localStorage.removeItem(LAST_ACTIVE);
  endSession();
  window.dispatchEvent(new CustomEvent("session-expired", { detail }));
}

// The "Stay signed in" button
export function staySignedIn() {
  if (isIdle()) expireSession();
  else localStorage.setItem(LAST_ACTIVE, String(Date.now()));
}

// Watches for activity until the function it returns is called
export function watchIdle() {
  const check = () => {
    if (hasSession() && isIdle()) expireSession();
  };

  const onActivity = () => {
    // Check first: after the computer wakes from sleep, the first mouse
    // movement must not bring an old session back to life.
    check();
    if (!hasSession()) return;
    // While the warning is open only its button counts, so a bumped mouse
    // doesn't keep an empty desk signed in.
    const left = timeLeft();
    if (left > WARN_BEFORE && left <= IDLE_LIMIT - SAVE_EVERY) {
      localStorage.setItem(LAST_ACTIVE, String(Date.now()));
    }
  };

  const onVisible = () => {
    if (document.visibilityState === "visible") check();
  };

  // Another tab ended the session, so this one closes too
  const onStorage = (event) => {
    if (event.key !== ACCESS || event.newValue) return;
    const loggedOut = localStorage.getItem(LAST_ACTIVE) !== null;
    window.dispatchEvent(new CustomEvent("session-expired", { detail: { loggedOut } }));
  };

  // Logged in before this existed: start counting from now
  if (hasSession() && !localStorage.getItem(LAST_ACTIVE)) {
    localStorage.setItem(LAST_ACTIVE, String(Date.now()));
  }
  check();

  const options = { capture: true, passive: true };
  const timer = setInterval(check, CHECK_EVERY);
  ACTIVITY.forEach((name) => window.addEventListener(name, onActivity, options));
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("storage", onStorage);

  return () => {
    clearInterval(timer);
    ACTIVITY.forEach((name) => window.removeEventListener(name, onActivity, options));
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("storage", onStorage);
  };
}
