import i18next from "i18next";
import { groupExaminations } from "../results/examHelpers";
import { examName, examOptions, isMissing, withoutSharedStart, withoutTerm } from "../examAnalytics";

const PAGE = "/examinations/analytics";

// The pages of the analytics, for links
export const schoolPage = (examId) => `${PAGE}?school=${examId}`;
export const classPage = (examId) => `${PAGE}?exam=${examId}`;
export const studentPage = (student) =>
  `${PAGE}?exam=${student.examination}&student=${student.id}`;

// From one of these links, the link back goes to the same place on the page
export const FROM_SCHOOL = { fromList: true };

/** Exams to choose from, one for all classes together: { value, label, ... } */
export function schoolExams(examinations) {
  const groups = groupExaminations(examinations).map(({ exams, title, term }) => ({
    value: exams[0].id,
    title,
    termLabel: term,
    ids: exams.map((exam) => String(exam.id)),
    hasMarks: exams.some((exam) => exam.subjects.some((paper) => paper.student_count > 0)),
  }));
  return examOptions(groups).map((option) => {
    const group = groups.find(({ value }) => String(value) === option.value);
    return { ...option, ids: group.ids, hasMarks: group.hasMarks };
  });
}

// What changed between the two numbers as they are shown, so they always add up
export const changeOf = (now, before, digits = 0) =>
  isMissing(now) || isMissing(before)
    ? null
    : Number((Number(now.toFixed(digits)) - Number(before.toFixed(digits))).toFixed(digits));

export const changeWords = (change, digits = 0) => {
  if (change === 0) return i18next.t("analytics.same");
  return `${change < 0 ? i18next.t("analytics.down") : i18next.t("analytics.up")} ${Math.abs(change).toFixed(digits)}`;
};

export const signed = (change, digits = 0) => {
  if (change === 0) return "0";
  return `${change < 0 ? "−" : "+"}${Math.abs(change).toFixed(digits)}`;
};

/** One for each learning area of each class, with everything a screen shows of it. */
export const cellsOf = (data) => {
  const names = new Map(data.subjects.map(({ id, name }) => [id, name]));
  return data.classes.flatMap((schoolClass) =>
    schoolClass.areas.map((area) => ({
      ...area,
      key: `${schoolClass.examination}-${area.subject}`,
      name: `${schoolClass.name} ${names.get(area.subject)}`,
      schoolClass,
      change: changeOf(area.mean, area.previous),
    }))
  );
};

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

/** The learning areas to talk to a teacher about. */
export function attentionFor(cells) {
  const marked = cells.filter(({ mean }) => mean !== null);
  const drops = marked
    .filter(({ change }) => change < 0)
    .sort((a, b) => a.change - b.change || a.mean - b.mean)
    .slice(0, 3);
  const lows = marked
    .filter((cell) => ["AE", "BE"].includes(cell.level) && !drops.includes(cell))
    .sort((a, b) => a.mean - b.mean)
    .slice(0, 3);
  // A class without any marks is one line, not one for every learning area
  const missing = cells
    .filter(({ mean, schoolClass }) => mean === null && schoolClass.sat > 0)
    .sort(byName);
  return { drops, lows, missing };
}

export const mostImproved = (cells) =>
  cells
    .filter(({ change }) => change > 0)
    .sort((a, b) => b.change - a.change || b.mean - a.mean)
    .slice(0, 5);

/** The exams along the bottom of a chart. values: one for each sitting, or null. */
export function chartItems(sittings, values) {
  const names = withoutSharedStart(
    sittings.map(({ title, term_label: term }) => withoutTerm(title, term))
  );
  const years = new Set(sittings.map(({ term_label: term }) => term.slice(-4)));
  return sittings
    .map(({ term_label: term }, index) => ({
      key: index,
      name: names[index],
      term: years.size > 1 ? term : term.slice(0, -5),
      value: values[index],
    }))
    .filter(({ value }) => !isMissing(value));
}

export const sittingName = ({ title, term_label: term }) =>
  examName(withoutTerm(title, term), term);
