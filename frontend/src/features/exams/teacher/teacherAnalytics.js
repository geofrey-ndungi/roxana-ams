import { examOptions, isMissing, levelGroup } from "../examAnalytics";
import { groupExaminations } from "../results/examHelpers";
import { changeOf } from "../school/schoolAnalytics";

export const LOW = 50;
export const LEVELS = ["BE", "AE", "ME", "EE"];
const BINS = [0, 30, 40, 50, 60, 70, 80, 90];

export const paperName = ({ subject_name: subject, class_name: className }) =>
  `${subject}, ${className}`;

/** The exams this teacher can look at, one for all classes together:
    { value, label, ..., exams: [{ id, class_name }] } */
export function releasedExams(examinations) {
  const groups = groupExaminations(
    examinations.filter((exam) => exam.released_at && exam.subjects.length)
  );
  return examOptions(
    groups.map(({ key, title, term }) => ({ value: key, title, termLabel: term }))
  ).map((option) => ({
    ...option,
    exams: groups.find(({ key }) => key === option.value).exams,
  }));
}

// The exam to compare with: the last one before this that the class sat
const before = (trend, current) => trend.slice(0, current).findLastIndex((value) => !isMissing(value));

/** What the page shows of one learning area in one class. The server only sends the
    marks: every number here is counted from them. */
export function readPaper(paper, current) {
  const previous = before(paper.trend, current);
  const withChange = (trend) => changeOf(trend[current], trend[previous]);
  const students = paper.students.map((student) => ({
    ...student,
    mark: student.trend[current],
    level: student.grade && levelGroup(student.grade),
    change: withChange(student.trend),
  }));
  const marks = students.map(({ mark }) => mark).filter((mark) => !isMissing(mark));
  return {
    ...paper,
    key: `${paper.examination}-${paper.subject}`,
    students,
    marks,
    mean: paper.trend[current],
    change: withChange(paper.trend),
    hasPrevious: previous >= 0,
    // The exams that this class sat, by their place in the list of all exams
    sat: paper.trend.map((_, index) => index).filter((index) => !isMissing(paper.trend[index])),
  };
}

/** How many students have each level, in every ten marks. */
export function marksInTens(students) {
  return BINS.map((from, index) => {
    const to = BINS[index + 1] ?? 101;
    const inside = students.filter(({ mark }) => !isMissing(mark) && mark >= from && mark < to);
    return {
      name: `${from}–${to === 101 ? 100 : to - 1}`,
      count: inside.length,
      // A grade level can start in the middle of ten marks
      levels: LEVELS.map((level) => ({
        level,
        count: inside.filter((student) => student.level === level).length,
      })),
    };
  });
}

/** The three best. Equal marks share a place. */
export function topThree(students) {
  const ranked = students
    .filter(({ mark }) => !isMissing(mark))
    .sort((a, b) => b.mark - a.mark || a.name.localeCompare(b.name));
  return ranked.slice(0, 3).map((student) => ({
    ...student,
    place: 1 + ranked.filter(({ mark }) => mark > student.mark).length,
  }));
}

export const isLow = (mark) => !isMissing(mark) && mark < LOW;
