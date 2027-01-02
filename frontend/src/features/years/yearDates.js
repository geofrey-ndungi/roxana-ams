import i18next from "i18next";
import { localeFor } from "../../utils/format";

// Dates are strings like "2026-10-16", and are counted in whole days so that no
// time zone can move them.
const DAY = 24 * 60 * 60 * 1000;
export const dayNumber = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const isoOf = (number) => new Date(number * DAY).toISOString().slice(0, 10);

// sayDate("2026-10-16") gives "16 Oct". options are those of toLocaleDateString.
export const sayDate = (iso, options) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(localeFor("en-GB"), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    ...options,
  });

// In the sheet, rows are [start, end] pairs: the year first, then its three terms.
const EMPTY = ["", ""];
const rowOf = ({ start_date, end_date }) => [start_date, end_date];
const pad = (terms) => [...terms, EMPTY, EMPTY, EMPTY].slice(0, 3);

// The dates of the last year that has terms, moved to another year by whole weeks,
// so a Monday stays a Monday. years: newest first.
function movedTo(year, years) {
  const base = years.find((other) => other.terms.length && other.year !== year);
  if (!base || !(year > 2000 && year < 2100)) return null;
  const start = dayNumber(base.start_date);
  const goal = dayNumber(`${year}${base.start_date.slice(4)}`) || start;
  let weeks = Math.round((goal - start) / 7);
  // From 1 January it can land in the last days of the year before
  if (isoOf(start + weeks * 7) < `${year}`) weeks += 1;
  const move = (row) => row.map((iso) => isoOf(dayNumber(iso) + weeks * 7));
  return { from: base.year, year: move(rowOf(base)), terms: pad(base.terms.map(rowOf).map(move)) };
}

export function draftForNew(years, year = Math.max(...years.map((one) => one.year)) + 1) {
  const moved = movedTo(year, years);
  return {
    year: String(year),
    rows: moved ? [moved.year, ...moved.terms] : [EMPTY, EMPTY, EMPTY, EMPTY],
    note: moved ? i18next.t("years.movedFrom", { year: moved.from }) : "",
  };
}

export function draftForEdit(year, years) {
  const terms = pad(year.terms.map(rowOf));
  const moved = year.terms.length ? null : movedTo(year.year, years);
  // Not before or after the dates this year already has
  const within = (iso) =>
    iso < year.start_date ? year.start_date : iso > year.end_date ? year.end_date : iso;
  return {
    year: String(year.year),
    rows: [
      rowOf(year),
      ...(moved ? moved.terms.map((row) => row.map((iso) => iso && within(iso))) : terms),
    ],
    note: moved ? i18next.t("years.termsMovedFrom", { year: moved.from }) : "",
  };
}

// What is wrong, for each row. The server has the same rules (school_year.py).
export function findProblems({ year, rows }, others) {
  const [yearStart, yearEnd] = rows[0];
  let name = "";
  if (!year) name = i18next.t("years.addYear");
  else if (!/^20\d\d$/.test(year)) name = i18next.t("years.fourNumbers");
  else if (others.some((other) => String(other.year) === year)) {
    name = i18next.t("years.alreadyHere", { year });
  }

  const problems = rows.map(([start, end], index) => {
    if (!start || !end) return i18next.t("years.addBoth");
    if (end <= start) return i18next.t("years.endsBefore");
    if (index === 0) {
      if (!name && !start.startsWith(year)) return i18next.t("years.shouldStartIn", { year });
      const hit = others.find((other) => start <= other.end_date && other.start_date <= end);
      return hit ? i18next.t("years.overlaps", { year: hit.year }) : "";
    }
    if (yearStart && yearEnd && (start < yearStart || end > yearEnd))
      return i18next.t("years.outside");
    const [, previousEnd] = rows[index - 1];
    if (index > 1 && previousEnd && start <= previousEnd) {
      return i18next.t("years.startAfter", { number: index - 1 });
    }
    return "";
  });
  return { name, rows: problems };
}

// Days with attendance that were in a term, and wouldn't be in one any more
export function countLeftOut(year, rows) {
  const isIn = (day, terms) => terms.some(([start, end]) => start <= day && day <= end);
  const before = year.terms.map(rowOf);
  return year.attendance_days.filter(
    (day) => isIn(day, before) && !isIn(day, rows.slice(1)),
  ).length;
}

// Where the months, the terms and today go on a strip from the first month of the
// year to the last. Positions are percents of its width. Null without good dates.
export function layOut([yearStart, yearEnd], terms, today) {
  if (!yearStart || !yearEnd || yearEnd <= yearStart) return null;
  if (dayNumber(yearEnd) - dayNumber(yearStart) > 800) return null;

  const firstDay = dayNumber(`${yearStart.slice(0, 8)}01`);
  const months = [];
  let day = firstDay;
  while (day <= dayNumber(yearEnd)) {
    const date = new Date(day * DAY);
    const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / DAY;
    months.push({ start: day, days: next - day });
    day = next;
  }

  const total = day - firstDay;
  const percent = (days) => `${(days / total) * 100}%`;
  const inside = (days) => Math.max(0, Math.min(total, days));
  const now = dayNumber(today);

  const bars = terms.map(([start, end], index) => {
    if (!start || !end || end < start) return null;
    const [first, last] = [dayNumber(start), dayNumber(end)];
    const left = inside(first - firstDay);
    const isNow = first <= now && now <= last;
    const weeks = Math.ceil((last - first + 1) / 7);
    return {
      name: `Term ${index + 1}`,
      index,
      dates: i18next.t("common.dateRange", { from: sayDate(start), to: sayDate(end) }),
      length: isNow
        ? i18next.t("years.nowWeek", { week: Math.floor((now - first) / 7) + 1, of: weeks })
        : i18next.t("common.weekCount", { count: weeks }),
      state: isNow ? "is-now" : last < now ? "is-over" : "",
      style: { left: percent(left), width: percent(inside(last + 1 - firstDay) - left) },
    };
  });

  // Between two terms. A few days off are too narrow for the word.
  const holidays = terms.slice(1).map(([next], index) => {
    const [, end] = terms[index];
    if (!bars[index] || !bars[index + 1]) return null;
    const first = dayNumber(end) + 1;
    const days = dayNumber(next) - first;
    if (days < 10) return null;
    return {
      length: i18next.t("common.weekCount", { count: Math.round(days / 7) }),
      style: { left: percent(first - firstDay), width: percent(days) },
    };
  });

  const isInTerm = bars.some((bar) => bar?.state === "is-now");
  const isOnStrip = now >= firstDay && now < day;
  return {
    months: months.map(({ start, days }) => ({
      name: sayDate(isoOf(start), { day: undefined }),
      style: { left: percent(start - firstDay), width: percent(days) },
    })),
    terms: bars.filter(Boolean),
    holidays: holidays.filter(Boolean),
    // The line for today is only drawn between terms
    today: isOnStrip && !isInTerm ? percent(now - firstDay + 0.5) : null,
  };
}
