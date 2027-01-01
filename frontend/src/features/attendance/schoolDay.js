// Days are strings like "2026-10-16", and a school day is a weekday.

export const isWeekend = (iso) => [0, 6].includes(new Date(iso).getUTCDay());

// The next school day, or with -1 the one before
export const stepDay = (iso, by) => {
  const day = new Date(iso);
  do day.setUTCDate(day.getUTCDate() + by);
  while ([0, 6].includes(day.getUTCDay()));
  return day.toISOString().slice(0, 10);
};

// Today, or Friday in the weekend. ("en-CA" writes dates in the order we need.)
export const lastSchoolDay = () => {
  const today = new Date().toLocaleDateString("en-CA");
  return isWeekend(today) ? stepDay(today, -1) : today;
};

// The day in the address, unless someone typed one that can't be
export const readDay = (text, last) => {
  const isDay =
    /^\d{4}-\d\d-\d\d$/.test(text || "") &&
    !Number.isNaN(Date.parse(text)) &&
    new Date(text).toISOString().startsWith(text);
  return isDay && text <= last && !isWeekend(text) ? text : last;
};

// "Fri 16 Oct", with the year when it isn't this one
export const formatDay = (iso, last) =>
  new Date(iso)
    .toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: iso.slice(0, 4) === last.slice(0, 4) ? undefined : "numeric",
      timeZone: "UTC",
    })
    .replace(",", "");
