// The school days. The numbers match the ones the server uses.
export const DAYS = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
];

// How tall one minute is. A 35-minute lesson is 70px tall.
// Make this smaller if the calendar feels too tall.
export const PX_PER_MINUTE = 2;
export const LESSON_DURATION_MINUTES = 35;

// The old solid colours. The calendar no longer uses them, but they are
// kept here in case another file (for example the print dialog) still does.
export const COLORS = [
  "#3f51b5",
  "#0b8043",
  "#d9480f",
  "#8e24aa",
  "#0277bd",
  "#c62828",
  "#2e7d6b",
  "#546e7a",
];

// Soft colours for the calendar: a light fill (bg) with dark text (fg).
// A subject always gets the same pair, because we pick by its id.
// The order matches COLORS above, so each subject keeps a similar hue.
export const SUBJECT_TINTS = [
  { bg: "#e0e4f9", fg: "#26347f" }, // indigo
  { bg: "#dcf1e2", fg: "#14502a" }, // green
  { bg: "#fbe6d6", fg: "#7a3510" }, // orange
  { bg: "#ede0f6", fg: "#53217a" }, // purple
  { bg: "#d9eaf8", fg: "#0f4570" }, // blue
  { bg: "#fbe4e1", fg: "#7a1b14" }, // red
  { bg: "#d6ece8", fg: "#11504a" }, // teal
  { bg: "#e4e8ec", fg: "#36424f" }, // slate
];

// "08:40:00" becomes 520 (minutes since midnight)
export const toMinutes = (time) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// "08:00:00" becomes "08:00"
export const timeLabel = (time) => time.slice(0, 5);