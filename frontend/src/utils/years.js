import i18next from "i18next";
import { localeFor } from "./format";

// Today where this computer is, as "2026-10-15"
const todayIso = () => new Date().toLocaleDateString("en-CA");

const byStart = (items) =>
  [...items].sort((a, b) => a.start_date.localeCompare(b.start_date));

// The year or term going on now. In a break it is the one that ended last. The
// same rule as academics/school_year.py on the server.
export const currentOf = (items, today = todayIso()) =>
  byStart(items).findLast((item) => item.start_date <= today) || byStart(items)[0];

// For something new: the term going on, and in a break the next one
export const upcomingOf = (items, today = todayIso()) =>
  byStart(items).find((item) => item.end_date >= today) || byStart(items).at(-1);

const dayOf = (iso, options) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(localeFor("en-GB"), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    ...options,
  });

// What the office should know when the year isn't simply the one going on now
const startingNote = (year, current, next, today) => {
  if (year.id !== current.id) {
    return i18next.t("years.showsFrom", {
      date: dayOf(year.start_date, { year: "numeric" }),
    });
  }
  if (year.end_date < today && next) {
    return i18next.t("years.enrollNext", {
      year: year.year,
      date: dayOf(year.end_date),
      next: next.year,
    });
  }
  return "";
};

// The current year and the ones after it, which a new student can start in
export const startingYears = (years, today = todayIso()) => {
  const current = currentOf(years, today);
  return years
    .filter((year) => year.year >= current.year)
    .sort((a, b) => a.year - b.year)
    .map((year, index, starting) => ({
      value: String(year.id),
      label: String(year.year),
      note: startingNote(year, current, starting[index + 1], today),
    }));
};

// The year to move a whole class into: the one going on now. Between two years it is
// the one that starts next, so nobody lands in a year that is already over.
export const enrollmentYear = (years, today = todayIso()) => {
  const sorted = byStart(years);
  return sorted.find((year) => year.end_date >= today) || sorted.at(-1);
};

export const yearOptions = (years, today = todayIso()) =>
  years.map((year) => ({
    value: String(year.id),
    label:
      year.end_date < today
        ? i18next.t("years.endedYear", { year: year.year })
        : String(year.year),
  }));
