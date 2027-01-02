import i18next from "i18next";
import { withWords } from "../../i18n/words";

// label: the name of its word
export const STATUSES = {
  PRESENT: { label: "attendance.PRESENT", tone: "is-green" },
  LATE: { label: "attendance.LATE", tone: "is-orange" },
  EXCUSED: { label: "attendance.EXCUSED", tone: "is-blue" },
  ABSENT: { label: "attendance.ABSENT", tone: "is-red" },
};

// [{ value, label, tone }], with the words themselves
export const statusOptions = () =>
  withWords(
    Object.entries(STATUSES).map(([value, status]) => ({ value, ...status })),
  );

// The ones the office can choose from. They are saved in English.
export const REASONS = ["Sick", "Family", "Travel", "Other"];

// A teacher can have written something of their own, which stays as it is
export const reasonText = (reason) =>
  REASONS.includes(reason) ? i18next.t(`attendance.reasons.${reason}`) : reason;

export const countStatuses = (students) => {
  const counts = { PRESENT: 0, LATE: 0, EXCUSED: 0, ABSENT: 0 };
  students.forEach(({ status }) => {
    if (status) counts[status] += 1;
  });
  return counts;
};

export const percent = (rate) => `${Math.round(rate)}%`;

// Late students are in school, so they count as present. Null if nobody is marked.
export const rateOf = (counts) => {
  const marked = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return marked ? ((counts.PRESENT + counts.LATE) / marked) * 100 : null;
};
