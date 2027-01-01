export const STATUSES = {
  PRESENT: { label: "Present", tone: "is-green" },
  LATE: { label: "Late", tone: "is-orange" },
  EXCUSED: { label: "Excused", tone: "is-blue" },
  ABSENT: { label: "Absent", tone: "is-red" },
};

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
