import Segments from "../../components/Segments";
import { BirthRow, Row, TextRow } from "../students/StudentRows";
import { WRONG } from "./teacherForm";

const GENDERS = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
];

// The details of a teacher, on "New teacher" and "Edit teacher".
// errorOf(field) gives a message, or true when the field is only missing.
function TeacherRows({ teacher, errorOf, onChange }) {
  const wrong = (field) => {
    const error = errorOf(field);
    return typeof error === "string" ? WRONG[field] || error : error;
  };
  const text = (field) => ({
    value: teacher[field],
    error: wrong(field),
    onChange: (value) => onChange({ [field]: value }),
  });

  return (
    <>
      <TextRow label="First name" required maxLength={150} {...text("first_name")} />
      <TextRow label="Last name" required maxLength={150} {...text("last_name")} />
      <Row label="Gender" error={wrong("gender")}>
        <Segments
          className="ns-gender"
          label="Gender"
          options={GENDERS}
          value={teacher.gender}
          onChange={(gender) => onChange({ gender })}
        />
      </Row>
      <TextRow label="Phone" type="tel" required maxLength={20} {...text("phone_number")} />
      <TextRow label="Email" type="email" required maxLength={254} {...text("email")} />
      <BirthRow
        birth={teacher.birth}
        error={wrong("birth")}
        onChange={(birth) => onChange({ birth })}
      />
      <TextRow label="Residence" maxLength={255} {...text("residence")} />
    </>
  );
}

export default TeacherRows;
