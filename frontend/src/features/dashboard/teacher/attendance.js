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
