import i18next from "i18next";
import { byName } from "../announcements/announcement";

const sortClasses = (subject) => ({ ...subject, classes: [...subject.classes].sort(byName) });

export const sortSubjects = (subjects) => subjects.map(sortClasses).sort(byName);

// "5 classes, 3 teachers"
export const summaryOf = ({ classes }) => {
  const teachers = new Set(classes.map(({ teacher }) => teacher).filter(Boolean)).size;
  if (!classes.length) return i18next.t("subjects.noClasses");
  const text = i18next.t("common.classCount", { count: classes.length });
  return teachers ? `${text}, ${i18next.t("common.teacherCountIn", { count: teachers })}` : text;
};

// "No teacher in Grade 7 and 9", or nothing when every class has one
export const gapOf = ({ classes }) => {
  const names = classes.filter(({ teacher }) => !teacher).map(({ name }) => name);
  if (!names.length) return "";
  if (names.length === classes.length && names.length > 1)
    return i18next.t("subjects.noTeacherAnywhere");
  // "Grade" once is enough
  const short = names.every((name) => name.startsWith("Grade "))
    ? names.map((name, index) => (index ? name.slice(6) : name))
    : names;
  const last = short.pop();
  return i18next.t("subjects.noTeacherIn", {
    classes: short.length ? i18next.t("common.andLast", { names: short.join(", "), last }) : last,
  });
};

export const problemOf = (error) => {
  const { status, data } = error.response ?? {};
  if (status === 404) return i18next.t("subjects.gone");
  return (
    data?.detail || data?.name?.[0] || data?.classes?.[0] || i18next.t("common.nothingChanged")
  );
};
