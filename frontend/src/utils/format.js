import i18next from "i18next";

// The browser writes the names of days and months in the chosen language
export const localeFor = (english) => (i18next.language === "en" ? english : i18next.language);

// "2026-10-15" becomes "Thursday, October 15".
// timeZone "UTC" stops the day from shifting by one in some browsers.
export const formatDayLong = (iso) =>
  new Date(iso).toLocaleDateString(localeFor("en-US"), {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

// 1 is "Mon" and 0 is "Sun". Browsers have no short ones in Kiswahili.
export const shortWeekday = (day) => i18next.t(`dates.weekdays.${day}`);

// "2026-10-15" becomes "Thu"
export const formatWeekdayShort = (iso) => shortWeekday(new Date(iso).getUTCDay());

// "2026-10-15" becomes "Oct 15"
export const formatMonthDay = (iso) =>
  new Date(iso).toLocaleDateString(localeFor("en-US"), {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

// "2026-10-15" becomes "Thursday 15 October"
export const formatDayFull = (iso) => {
  const date = new Date(iso);
  const part = (options) =>
    date.toLocaleDateString(localeFor("en-US"), { ...options, timeZone: "UTC" });
  return `${part({ weekday: "long" })} ${date.getUTCDate()} ${part({ month: "long" })}`;
};

// "2026-10-15" becomes "15 October", or "15 Oct" with "short"
export const formatDate = (iso, month = "long") =>
  new Date(iso).toLocaleDateString(localeFor("en-GB"), { day: "numeric", month, timeZone: "UTC" });

// "2012-03-05" becomes "5 March 2012"
export const formatDateLong = (iso) =>
  new Date(iso).toLocaleDateString(localeFor("en-GB"), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// A moment in the last day or so: "active now", "today at 09:42" or "yesterday at 18:05"
export const formatLastSeen = (iso) => {
  const seen = new Date(iso);
  const now = new Date();
  // The server saves it every 2 minutes, so this is a little longer
  if (now - seen < 5 * 60 * 1000) return i18next.t("dates.activeNow");
  const time = seen.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return i18next.t(seen.getDate() === now.getDate() ? "dates.todayAt" : "dates.yesterdayAt", {
    time,
  });
};

// plural(1, "student") gives "1 student", plural(3, "class", "classes") gives "3 classes".
export const plural = (n, word, pluralWord) =>
  `${n} ${n === 1 ? word : pluralWord || word + "s"}`;

// Downloads rows (a list of lists) as a CSV file that Excel can open.
export const downloadCsv = (filename, rows) => {
  // Every cell goes in quotes, with any quote inside it doubled,
  // so names containing commas or quotes can't break the columns.
  const csv = rows
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n");

  // The "\uFEFF" at the start makes Excel read names in UTF-8 correctly.
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename.replace(/\s+/g, "-").toLowerCase();
  link.click();

  URL.revokeObjectURL(url);
};
