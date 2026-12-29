export const EXAM_RESULTS_PATH = "/examinations/results";

export const errorMessage = (error, fallback) =>
  error.response?.data?.detail || fallback;

export const formatExamDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};

export const formatMark = (value) => {
  const number = Number(value);
  return Number.isInteger(number) ? String(number) : number.toFixed(2);
};

// A class is "complete" when every subject has submitted its marks.
export const isExamComplete = (exam) =>
  Number(exam.subject_count) > 0 && exam.submitted_count === exam.subject_count;

// The backend stores one examination per class. Those with the same title and
// term are shown to the admin as a single examination.
export const getExamGroupKey = (exam) =>
  `${exam.term ?? exam.term_label}:${exam.title.trim()}`;

const getExamYear = (termLabel) =>
  String(termLabel || "").match(/\b\d{4}\b/)?.[0] || "";

export const groupExaminations = (examinations) => {
  const groups = new Map();
  examinations.forEach((exam) => {
    const key = getExamGroupKey(exam);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        title: exam.title,
        term: exam.term_label,
        year: getExamYear(exam.term_label),
        exams: [],
      });
    }
    groups.get(key).exams.push(exam);
  });

  return Array.from(groups.values()).map((group) => ({
    ...group,
    exams: group.exams.sort((a, b) => a.class_name.localeCompare(b.class_name)),
    isReleased: group.exams.every((exam) => Boolean(exam.released_at)),
    createdAt: group.exams
      .map((exam) => exam.created_at)
      .filter(Boolean)
      .sort()
      .at(-1),
  }));
};

// Class rankings always show; subject rankings only for the chosen subject.
export const filterRankings = (rankings = [], subjectId) =>
  rankings.filter(
    (row) =>
      row.type === "CLASS" ||
      !subjectId ||
      String(row.subject) === String(subjectId)
  );

// Checks an edit before it is saved. Returns an `error` that blocks it, or a
// `warning` the admin has to confirm because marks or results would be lost.
export const checkExamChanges = (group, { term, school_classes }) => {
  const removedClasses = group.exams.filter(
    (exam) => !school_classes.includes(Number(exam.school_class))
  );
  const termChanged = Number(group.exams[0].term) !== term;
  const hasMarks = group.exams.some((exam) =>
    exam.subjects.some((subject) => Number(subject.student_count) > 0)
  );
  if (termChanged && hasMarks) {
    return {
      error:
        "The term can't be changed after marks have been entered. Create a new examination instead.",
    };
  }

  const hasSubmittedResults = group.exams.some(
    (exam) =>
      exam.released_at || exam.subjects.some((subject) => subject.submitted)
  );
  const warnings = [];
  if (removedClasses.length) {
    warnings.push(
      `Removing ${removedClasses.map((exam) => exam.class_name).join(", ")} will permanently delete their marks and results.`
    );
  }
  if (termChanged && hasSubmittedResults) {
    warnings.push(
      "Changing the term will rebuild subject assignments and reset submission and release status."
    );
  }
  return { warning: warnings.join(" ") };
};
