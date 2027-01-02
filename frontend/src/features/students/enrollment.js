import i18next from "i18next";
import api from "../../api/axios";

// What the two ways to enroll have in common, the list and the board.
// A place is where a student goes for the year: the id of a class, LEAVING, or
// null while they have no class yet.

export const LEAVING = "leaving";

export const loadLists = async () => {
  const [students, enrollments, leavers, classes, years] = await Promise.all([
    api.get("/students/"),
    api.get("/enrollments/"),
    api.get("/enrollments/leavers/"),
    api.get("/school-classes/"),
    api.get("/academic-years/"),
  ]);
  return {
    students: students.data.students,
    enrollments: enrollments.data,
    leavers: leavers.data,
    classes: classes.data,
    years: years.data,
  };
};

// Every student with their place for one year, and lastClass: the class they were
// last in before that year, or null for a new student.
export const placeStudents = (
  { students, enrollments, leavers, classes, years },
  yearId,
) => {
  const byId = new Map(classes.map((schoolClass) => [schoolClass.id, schoolClass]));
  const yearNumbers = new Map(years.map(({ id, year }) => [id, year]));
  const chosen = yearNumbers.get(Number(yearId));
  const places = new Map(
    leavers
      .filter((leaver) => leaver.academic_year === Number(yearId))
      .map((leaver) => [leaver.student, LEAVING]),
  );
  const last = new Map();

  enrollments.forEach((enrollment) => {
    const year = yearNumbers.get(enrollment.academic_year);
    if (year === chosen) places.set(enrollment.student, enrollment.school_class);
    else if (year < chosen && !(last.get(enrollment.student)?.year > year)) {
      last.set(enrollment.student, { year, schoolClass: byId.get(enrollment.school_class) });
    }
  });

  return students.map((student) => ({
    ...student,
    place: places.get(student.id) ?? null,
    lastClass: last.get(student.id)?.schoolClass ?? null,
  }));
};

export const byName = (a, b) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

// "Grade 7 East" is grade 7 with the stream "East"
const readName = (name) => {
  const [, grade, stream] = name.match(/(\d+)\s*(.*)$/) || [];
  return { grade: grade ? Number(grade) : null, stream: stream || "" };
};

// The columns for the students of one class: [{ place, name }], first those still
// waiting, then where they can go. from is null for new students.
// goal is where a whole class normally goes, or undefined when that isn't clear.
export const boardColumns = (from, classes, usedPlaces, lastYear) => {
  const sorted = [...classes].sort(byName);
  const column = ({ id, name }) => ({ place: id, name });
  if (!from) {
    return {
      columns: [{ place: null, name: i18next.t("enroll.newStudents") }, ...sorted.map(column)],
    };
  }

  const { grade, stream } = readName(from.name);
  const next =
    grade === null
      ? []
      : sorted.filter((schoolClass) => readName(schoolClass.name).grade === grade + 1);
  // Grade 7 East goes to Grade 8 East before Grade 8 West
  next.sort(
    (a, b) => (readName(b.name).stream === stream) - (readName(a.name).stream === stream),
  );
  // Someone may have been put in a class that isn't one of the usual ones
  const others = sorted.filter(
    (schoolClass) =>
      schoolClass.id !== from.id &&
      !next.includes(schoolClass) &&
      (grade === null || usedPlaces.has(schoolClass.id)),
  );

  const waiting = { place: null, name: lastYear ? `${from.name}, ${lastYear}` : from.name };
  const again = { place: from.id, name: i18next.t("enroll.again", { name: from.name }) };
  const leaving = { place: LEAVING, name: i18next.t("enroll.leaving") };
  // After the last class, leaving is what most of them do
  const isTop = grade !== null && next.length === 0;
  const rest = isTop
    ? [leaving, again, ...others.map(column)]
    : [...next.map(column), again, ...others.map(column), leaving];
  return { columns: [waiting, ...rest], goal: grade === null ? undefined : rest[0] };
};
