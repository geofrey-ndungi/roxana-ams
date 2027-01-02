import i18next from "i18next";

export const isMissing = (value) => value === null || value === undefined;

export const oneDecimal = (value) => Number(value).toFixed(1);

// 78 stays "78", 78.25 becomes "78.3"
export const mark = (value) => String(Math.round(value * 10) / 10);

// "Term 3 2026 Final" already names its term, "Mid-term" doesn't.
export const examName = (title, termLabel) =>
  !termLabel || title.toLowerCase().includes(termLabel.toLowerCase()) ? title : `${title}, ${termLabel}`;

// "Term 3 2026 Final" or "Final Term 3" in "Term 3 2026" -> "Final"
// But the term in "Mid Term 3" is part of the name.
const NOT_AFTER_MID = "(?<!\\b(?:mid|end|end of)[\\s-]+)";
export const withoutTerm = (title, termLabel) =>
  title
    .replace(new RegExp(`${NOT_AFTER_MID}\\b${termLabel}\\b`, "i"), "")
    .replace(new RegExp(`${NOT_AFTER_MID}\\b${termLabel.replace(/\s*\d{4}$/, "")}\\b`, "i"), "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,-]+|[\s,-]+$/g, "") || title;

const termOrder = (termLabel) => {
  const [term = 0, year = 0] = (termLabel.match(/\d+/g) ?? []).map(Number);
  return year * 10 + term;
};

/** For the dropdown to choose an exam: under its term, the newest first, and the
    classes of one exam together.
    exams: { value, title, termLabel, className, name }. The class can be left out,
    and also the name, which is what the exam is called inside its term */
export const examOptions = (exams) => {
  const titles = [...new Set(exams.map(({ title }) => title))];
  return [...exams]
    .sort(
      (a, b) =>
        termOrder(b.termLabel) - termOrder(a.termLabel) ||
        titles.indexOf(a.title) - titles.indexOf(b.title) ||
        (a.className ?? "").localeCompare(b.className ?? "", undefined, { numeric: true })
    )
    .map(({ value, title, termLabel, className, name }) => ({
      value: String(value),
      label: [name ? `${name}, ${termLabel}` : examName(title, termLabel), className].filter(Boolean).join(", "),
      group: termLabel,
      name: name ?? withoutTerm(title, termLabel),
      note: className,
    }));
};

/** The same for exams as the server sends them. The class is only there when there
    is more than one. */
export const examOptionsOf = (examinations) => {
  const hasOneClass = new Set(examinations.map((exam) => exam.class_name)).size < 2;
  return examOptions(
    examinations.map((exam) => ({
      value: exam.id,
      title: exam.title,
      name: exam.name,
      termLabel: exam.term_label,
      className: hasOneClass ? undefined : exam.class_name,
    }))
  );
};

// In English, for the papers
export const LEVEL_NAMES = {
  EE: "Exceeding",
  ME: "Meeting",
  AE: "Approaching",
  BE: "Below",
};

// group: "EE"
export const levelName = (group) => i18next.t(`exams.levels.${group}`);

// "EE1" and "EE2" both belong to "EE"
export const levelGroup = (grade) => grade.slice(0, 2);

// levels run from highest to lowest: "80 to 100", "65 to 79"
export const levelRange = (levels, index) =>
  i18next.t("exams.range", {
    from: levels[index].minimum,
    to: index ? levels[index - 1].minimum - 1 : 100,
  });

export const average = (values) =>
  values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : null;

// Subjects in the exam that a student has no mark for
export const absentSubjects = (exam, marks) =>
  exam.subjects.filter(
    (subject) => !marks.some((mark) => mark.subject === subject.subject)
  );

// The headline numbers for one student's marks, each with its name in "exams"
export const summarise = (marks, levels) => {
  const mean = average(marks.map((mark) => Number(mark.percentage)));
  const points = marks.map((mark) => mark.points).filter((value) => !isMissing(value));
  const level = levels.find((item) => mean >= item.minimum);
  return [
    [oneDecimal(mean), "mean"],
    level && [level.grade, "level"],
    points.length > 0 && [
      String(points.reduce((sum, value) => sum + value, 0)),
      "totalPoints",
    ],
    points.length > 0 && [oneDecimal(average(points)), "meanPoints"],
  ].filter(Boolean);
};

// "Demo - Opener", "Demo - Final" -> "Opener", "Final"
export const withoutSharedStart = (names) => {
  const start = names[0]?.split(" - ")[0];
  return names.length > 1 && names.every((name) => name.startsWith(`${start} - `))
    ? names.map((name) => name.slice(start.length + 3))
    : names;
};

// A subject teacher ranks the class by their own papers only, so the page has to say
// which: " in Science". Nothing for someone who sees every learning area.
export const rankedIn = ({ is_partial: isPartial, subjects }) => {
  if (!isPartial) return "";
  const where =
    subjects.length === 1
      ? i18next.t("analytics.inSubject", { subject: subjects[0].name })
      : i18next.t("analytics.inYourAreas");
  return ` ${where}`;
};
