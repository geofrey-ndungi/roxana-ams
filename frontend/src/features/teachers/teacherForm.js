import i18next from "i18next";
import { birthDate } from "../students/studentForm";

// What "New teacher" and "Edit teacher" have in common, apart from how it looks.

export const REQUIRED = ["first_name", "last_name", "gender", "phone_number", "email"];
export const TEXT_FIELDS = [...REQUIRED, "residence"];

// What to say when something is filled in wrongly, here or by the server
export const WRONG = {
  phone_number: "teachers.checkPhone",
  email: "teachers.checkEmail",
  birth: "teachers.checkBirth",
};

// The same phone rule as the server's check_phone. The server checks the email
// more closely.
const LOOKS_RIGHT = {
  phone_number: /^\+?[0-9][0-9 ()-]{6,18}$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
};

export const findWrong = (teacher) =>
  Object.fromEntries(
    Object.entries(LOOKS_RIGHT)
      .filter(([field, rule]) => teacher[field].trim() && !rule.test(teacher[field].trim()))
      .map(([field]) => [field, i18next.t(WRONG[field])]),
  );

// A photo can't travel inside JSON, so everything goes as a form.
// A file is a new photo, null removes it, and undefined leaves it alone.
export const toFormData = (teacher) => {
  const data = new FormData();
  TEXT_FIELDS.forEach((field) => data.append(field, teacher[field].trim()));
  data.append("date_of_birth", birthDate(teacher.birth) || "");
  if (teacher.photo !== undefined) data.append("photo", teacher.photo ?? "");
  return data;
};
