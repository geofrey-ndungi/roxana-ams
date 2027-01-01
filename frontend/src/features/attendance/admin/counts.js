import { STATUSES } from "../../dashboard/attendance";

const KEYS = Object.keys(STATUSES);

export const markedOf = (counts) => KEYS.reduce((sum, key) => sum + counts[key], 0);

// The whole school: every class added up
export const addCounts = (classes) =>
  Object.fromEntries(
    KEYS.map((key) => [key, classes.reduce((sum, { counts }) => sum + counts[key], 0)]),
  );

// The classes still to be marked come first, and those without students last
const level = ({ counts, students }) => {
  if (students === 0) return 3;
  const marked = markedOf(counts);
  if (marked === 0) return 0;
  return marked < students ? 1 : 2;
};

export const isDone = (schoolClass) => level(schoolClass) === 2;

export const byWaiting = (a, b) =>
  level(a) - level(b) || a.name.localeCompare(b.name, undefined, { numeric: true });

const AWAY = ["ABSENT", "EXCUSED", "LATE"];

export const byStatus = (a, b) =>
  AWAY.indexOf(a.status) - AWAY.indexOf(b.status) ||
  a.class_name.localeCompare(b.class_name, undefined, { numeric: true }) ||
  a.name.localeCompare(b.name);
