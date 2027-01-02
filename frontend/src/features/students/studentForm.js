import i18next from "i18next";
import { localeFor } from "../../utils/format";

// The rules of the "New student" and "Edit student" forms, apart from how they
// look. The server checks everything again, since it is the one that has to be right.

export const GENDERS = [
  { value: "MALE", label: "students.boy" },
  { value: "FEMALE", label: "students.girl" },
];

// The names of the months in the chosen language
export const months = () =>
  Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: new Date(Date.UTC(2024, index, 1)).toLocaleDateString(localeFor("en-GB"), {
      month: "long",
      timeZone: "UTC",
    }),
  }));

// They are saved in English
export const RELATIONSHIPS = [
  "Mother",
  "Father",
  "Grandparent",
  "Aunt or uncle",
  "Brother or sister",
  "Other",
];

export const EMPTY_GUARDIAN = { name: "", relationship: "", phone_number: "", email: "" };

export const EMPTY_STUDENT = {
  first_name: "",
  last_name: "",
  admission_number: "",
  gender: "",
  birth: { day: "", month: "", year: "" },
  residence: "",
  phone_number: "",
  photo: null,
  classId: "",
  yearId: "", // only on "New student"
  guardians: [{ ...EMPTY_GUARDIAN, key: 0 }],
};

const TEXT_FIELDS = [
  "first_name",
  "last_name",
  "admission_number",
  "gender",
  "residence",
  "phone_number",
];

export const REQUIRED = ["first_name", "last_name", "gender", "classId", "admission_number"];

const GUARDIAN_FIELDS = Object.keys(EMPTY_GUARDIAN);
const GUARDIAN_REQUIRED = ["name", "relationship", "phone_number"];

// { day: "5", month: "3", year: "2014" } becomes "2014-03-05".
// Nothing filled in gives "", and a day that doesn't exist gives null.
export const birthDate = ({ day, month, year }) => {
  const parts = [year, month, day].map((part) => part.trim());
  if (parts.every((part) => !part)) return "";
  if (!/^\d{4}$/.test(parts[0]) || !parts.slice(1).every((part) => /^\d{1,2}$/.test(part))) {
    return null;
  }
  const iso = `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // JavaScript turns 30 February into 1 March, so see if the day stayed the same
  const exists = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
  return exists ? iso : null;
};

// "2014-03-05" becomes { day: "5", month: "3", year: "2014" }
export const splitBirth = (iso) => {
  const [year, month, day] = (iso || "").split("-");
  return {
    day: day ? String(Number(day)) : "",
    month: month ? String(Number(month)) : "",
    year: year || "",
  };
};

const emptyFields = (values, fields) => fields.filter((field) => !values[field].trim());

// The required fields that are still empty, with those of each guardian
export const findMissing = (student, required = REQUIRED) => {
  const fields = emptyFields(student, required);
  const guardians = Object.fromEntries(
    student.guardians.map((guardian) => [
      guardian.key,
      emptyFields(guardian, GUARDIAN_REQUIRED),
    ]),
  );
  const count = fields.length + Object.values(guardians).flat().length;
  return { fields, guardians, count };
};

// A photo can't travel inside JSON, so everything goes as a form. Empty fields
// are sent too, because on "Edit student" that means the old value was removed.
export const toFormData = (student) => {
  const data = new FormData();
  TEXT_FIELDS.forEach((field) => data.append(field, student[field].trim()));
  data.append("date_of_birth", birthDate(student.birth) || "");
  // A file is a new photo, null removes it, and undefined leaves it alone
  if (student.photo !== undefined) data.append("photo", student.photo ?? "");
  if (student.classId) data.append("school_class", student.classId);
  const guardians = student.guardians.map((guardian) =>
    Object.fromEntries(GUARDIAN_FIELDS.map((field) => [field, guardian[field].trim()])),
  );
  data.append("guardians", JSON.stringify(guardians));
  return data;
};

// The server's names for fields that are called something else here
const FIELD_NAMES = {
  date_of_birth: "birth",
  school_class: "classId",
  academic_year: "classId",
};
const FORM_FIELDS = [...TEXT_FIELDS, "email", "photo", ...Object.keys(FIELD_NAMES)];

const firstMessages = (errors) =>
  Object.fromEntries(
    Object.entries(errors).map(([field, messages]) => [field, [messages].flat()[0]]),
  );

// Puts what the server refused beside the right fields.
export const readErrors = (
  requestError,
  guardians,
  fallback = i18next.t("students.notAdded"),
) => {
  const general = { form: fallback };
  const { status, data } = requestError.response || {};
  if (!status) {
    return { form: i18next.t("common.serverUnreachable") };
  }
  if (typeof data?.detail === "string") return { form: data.detail };
  if (status !== 400 || !data || typeof data !== "object") return general;

  const errors = {};
  const { guardians: guardianErrors, ...rest } = data;
  Object.entries(firstMessages(rest)).forEach(([field, message]) => {
    if (FORM_FIELDS.includes(field)) errors[FIELD_NAMES[field] || field] = message;
  });
  if (guardianErrors && typeof guardianErrors === "object") {
    // The errors come by position in the list
    const byKey = {};
    Object.entries(guardianErrors).forEach(([index, found]) => {
      const guardian = guardians[index];
      if (guardian && found && typeof found === "object" && Object.keys(found).length) {
        byKey[guardian.key] = firstMessages(found);
      }
    });
    if (Object.keys(byKey).length) errors.guardians = byKey;
  }
  return Object.keys(errors).length ? errors : general;
};
