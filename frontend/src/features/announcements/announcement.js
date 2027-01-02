import i18next from "i18next";
import { fromServer } from "../../i18n/server";
import { formatDate, localeFor } from "../../utils/format";

export const MAX_FILE_MB = 5;
export const FILE_TYPES = ".pdf,image/jpeg,image/png,image/webp";

const pad = (number) => String(number).padStart(2, "0");

// The day on this computer, "2026-10-23"
export const isoToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

// "now", "today at 09:42", "yesterday", "7 September" or "7 September 2025"
export const formatSent = (iso) => {
  const sent = new Date(iso);
  const now = new Date();
  if (now - sent < 60 * 1000) return i18next.t("dates.now");
  if (sent.toDateString() === now.toDateString()) {
    return i18next.t("dates.todayAt", {
      time: `${pad(sent.getHours())}:${pad(sent.getMinutes())}`,
    });
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sent.toDateString() === yesterday.toDateString()) return i18next.t("dates.yesterday");
  return sent.toLocaleDateString(localeFor("en-GB"), {
    day: "numeric",
    month: "long",
    year: sent.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
};

// "Grade 5", "Grade 5 and Grade 6" or "Grade 5, Grade 6 and Grade 7"
export const joinNames = (names) =>
  names.length > 1
    ? i18next.t("common.andLast", {
        names: names.slice(0, -1).join(", "),
        last: names[names.length - 1],
      })
    : names[0];

export const byName = (a, b) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

// Who it went to: "Everyone", "Teachers" or "Grade 5, Grade 6"
export const audienceOf = ({ audience, classes }) => {
  if (audience !== "CLASSES") return i18next.t(`announcements.audience.${audience}`);
  return (
    [...classes]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .join(", ") || i18next.t("announcements.deletedClass")
  );
};

// The same in the middle of a line: "everyone" or "Grade 5, Grade 6"
export const toWhom = (item) => {
  const to = audienceOf(item);
  const isName = item.audience === "CLASSES" && item.classes.length > 0;
  return isName ? to : to[0].toLowerCase() + to.slice(1);
};

export const senderOf = (item) => {
  if (item.is_mine) return i18next.t("announcements.you");
  return item.from_office ? i18next.t("announcements.office") : fromServer(item.sender);
};

// The grey line of a teacher or a student: "New · School office · yesterday"
export const lineOf = (item) =>
  [item.is_new && i18next.t("announcements.isNew"), senderOf(item), formatSent(item.sent_at)]
    .filter(Boolean)
    .join(" · ");

// "Until 23 Oct" or "Ended 11 Sep"
export const untilOf = ({ until, has_ended: hasEnded }) =>
  until
    ? i18next.t(hasEnded ? "announcements.ended" : "announcements.until", {
        date: formatDate(until, "short"),
      })
    : "";

export const goneText = () => i18next.t("announcements.gone");

// What went wrong, in words for the person
export const problemOf = (error) => {
  if (error.response?.status === 404) return goneText();
  return error.response?.data?.detail || i18next.t("common.checkConnection");
};
