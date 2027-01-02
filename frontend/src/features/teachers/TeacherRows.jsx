import { useTranslation } from "react-i18next";
import Segments from "../../components/Segments";
import { BirthRow, Row, TextRow } from "../students/StudentRows";
import { WRONG } from "./teacherForm";
import { withWords } from "../../i18n/words";

const GENDERS = [
  { value: "MALE", label: "profile.genders.male" },
  { value: "FEMALE", label: "profile.genders.female" },
];

// The details of a teacher, on "New teacher" and "Edit teacher".
// errorOf(field) gives a message, or true when the field is only missing.
function TeacherRows({ teacher, errorOf, onChange }) {
  const { t } = useTranslation();
  const wrong = (field) => {
    const error = errorOf(field);
    return typeof error === "string" ? (WRONG[field] ? t(WRONG[field]) : error) : error;
  };
  const text = (field) => ({
    value: teacher[field],
    error: wrong(field),
    onChange: (value) => onChange({ [field]: value }),
  });

  return (
    <>
      <TextRow label={t("students.firstName")} required maxLength={150} {...text("first_name")} />
      <TextRow label={t("students.lastName")} required maxLength={150} {...text("last_name")} />
      <Row label={t("profile.gender")} error={wrong("gender")}>
        <Segments
          className="ns-gender"
          label={t("profile.gender")}
          options={withWords(GENDERS)}
          value={teacher.gender}
          onChange={(gender) => onChange({ gender })}
        />
      </Row>
      <TextRow
        label={t("profile.phone")}
        type="tel"
        required
        maxLength={20}
        {...text("phone_number")}
      />
      <TextRow
        label={t("profile.email")}
        type="email"
        required
        maxLength={254}
        {...text("email")}
      />
      <BirthRow
        birth={teacher.birth}
        error={wrong("birth")}
        onChange={(birth) => onChange({ birth })}
      />
      <TextRow label={t("profile.residence")} maxLength={255} {...text("residence")} />
    </>
  );
}

export default TeacherRows;
