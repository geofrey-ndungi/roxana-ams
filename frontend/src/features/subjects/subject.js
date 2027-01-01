import { plural } from "../../utils/format";
import { byName } from "../announcements/announcement";

const sortClasses = (subject) => ({ ...subject, classes: [...subject.classes].sort(byName) });

export const sortSubjects = (subjects) => subjects.map(sortClasses).sort(byName);

// "5 classes, 3 teachers"
export const summaryOf = ({ classes }) => {
  const teachers = new Set(classes.map(({ teacher }) => teacher).filter(Boolean)).size;
  if (!classes.length) return "No classes";
  const text = plural(classes.length, "class", "classes");
  return teachers ? `${text}, ${plural(teachers, "teacher")}` : text;
};

// "No teacher in Grade 7 and 9", or nothing when every class has one
export const gapOf = ({ classes }) => {
  const names = classes.filter(({ teacher }) => !teacher).map(({ name }) => name);
  if (!names.length) return "";
  if (names.length === classes.length && names.length > 1) return "No teacher in any class";
  // "Grade" once is enough
  const short = names.every((name) => name.startsWith("Grade "))
    ? names.map((name, index) => (index ? name.slice(6) : name))
    : names;
  const last = short.pop();
  return `No teacher in ${short.length ? `${short.join(", ")} and ${last}` : last}`;
};

export const problemOf = (error) => {
  const { status, data } = error.response ?? {};
  if (status === 404) return "It was changed or deleted. Refresh the page";
  return (
    data?.detail ||
    data?.name?.[0] ||
    data?.classes?.[0] ||
    "Nothing was changed. Check your connection and try again"
  );
};
