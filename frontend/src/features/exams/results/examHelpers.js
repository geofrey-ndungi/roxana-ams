export const EXAM_RESULTS_PATH = "/examinations/results";

export const errorMessage = (error, fallback) =>
  error.response?.data?.detail || fallback;

export const formatExamDate = (value, month = "short") => {
  if (!value) return "–";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "–";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month,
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

// "Opener term 1 2026" is just "Opener" when its term is already beside it
export const shortTitle = (group) => {
  const term = group.term.toLowerCase();
  const start = group.title.toLowerCase().indexOf(term);
  if (start < 0) return group.title;
  const rest = `${group.title.slice(0, start)} ${group.title.slice(start + term.length)}`
    .replace(/\s+/g, " ")
    .replace(/^[\s,-]+|[\s,-]+$/g, "");
  return rest || group.title;
};

// One section for each term, the newest first
export const groupByTerm = (groups) => {
  const terms = new Map();
  groups.forEach((group) => {
    if (!terms.has(group.term)) {
      terms.set(group.term, { title: group.term, year: group.year, groups: [] });
    }
    terms.get(group.term).groups.push(group);
  });
  return [...terms.values()].sort(
    (a, b) => b.year.localeCompare(a.year) || b.title.localeCompare(a.title)
  );
};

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
