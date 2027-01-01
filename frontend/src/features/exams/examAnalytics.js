export const isMissing = (value) => value === null || value === undefined;

export const oneDecimal = (value) => Number(value).toFixed(1);

// 78 stays "78", 78.25 becomes "78.3"
export const mark = (value) => String(Math.round(value * 10) / 10);

// "Term 3 2026 Final" already names its term, "Mid-term" doesn't.
export const examName = (title, termLabel) =>
  !termLabel || title.includes(termLabel) ? title : `${title}, ${termLabel}`;

// "Term 3 2026 Final" or "Final Term 3" in "Term 3 2026" -> "Final"
export const withoutTerm = (title, termLabel) =>
  title
    .replace(termLabel, "")
    .replace(new RegExp(`\\b${termLabel.replace(/\s*\d{4}$/, "")}\\b`), "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,-]+|[\s,-]+$/g, "") || title;

export const LEVEL_NAMES = {
  EE: "Exceeding",
  ME: "Meeting",
  AE: "Approaching",
  BE: "Below",
};

// "EE1" and "EE2" both belong to "EE"
export const levelGroup = (grade) => grade.slice(0, 2);

// levels run from highest to lowest: "80 to 100", "65 to 79"
export const levelRange = (levels, index) =>
  `${levels[index].minimum} to ${index ? levels[index - 1].minimum - 1 : 100}`;

export const average = (values) =>
  values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : null;

// Subjects in the exam that a student has no mark for
export const absentSubjects = (exam, marks) =>
  exam.subjects.filter(
    (subject) => !marks.some((mark) => mark.subject === subject.subject)
  );

// The headline numbers for one student's marks
export const summarise = (marks, levels) => {
  const mean = average(marks.map((mark) => Number(mark.percentage)));
  const points = marks.map((mark) => mark.points).filter((value) => !isMissing(value));
  const level = levels.find((item) => mean >= item.minimum);
  return [
    [oneDecimal(mean), "Mean marks"],
    level && [level.grade, "Level"],
    points.length > 0 && [
      String(points.reduce((sum, value) => sum + value, 0)),
      "Total points",
    ],
    points.length > 0 && [oneDecimal(average(points)), "Mean points"],
  ].filter(Boolean);
};

// "Demo - Opener", "Demo - Final" -> "Opener", "Final"
export const withoutSharedStart = (names) => {
  const start = names[0]?.split(" - ")[0];
  return names.length > 1 && names.every((name) => name.startsWith(`${start} - `))
    ? names.map((name) => name.slice(start.length + 3))
    : names;
};
