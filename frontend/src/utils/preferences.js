// What this browser remembers for someone's comfort. They can turn it off under
// Settings, Cookies and storage.
const OFF = "roxana-keep-nothing";
const KEYS = {
  theme: "roxana-appearance",
  sidebar: "roxana-sidebar-collapsed",
  language: "roxana-language",
  printing: "timetable-print-options",
};

export const keepsPreferences = () => localStorage.getItem(OFF) === null;

export const readPreference = (name) => localStorage.getItem(KEYS[name]);

export function savePreference(name, value) {
  if (keepsPreferences()) localStorage.setItem(KEYS[name], value);
}

// Off also forgets what was saved. That it is off is the one thing to remember.
export function setKeepsPreferences(keeps) {
  if (keeps) {
    localStorage.removeItem(OFF);
  } else {
    localStorage.setItem(OFF, "true");
    Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
  }
}
