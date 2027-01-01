import { useId, useRef } from "react";
import CustomDropdown from "../../components/CustomDropdown";
import Segments from "../../components/Segments";
import { GENDERS, MONTHS, RELATIONSHIPS } from "./studentForm";
import "./StudentRows.css";

// The rows that "New student", "Edit student" and "New teacher" have in common.

// One line of a card: the name on the left, what you fill in on the right.
// "error" is a message, or true when the field is only missing.
// "note" is something to know about what was chosen.
export function Row({ label, htmlFor, error, errorId, note, children }) {
  return (
    <div className={`ns-row ${error ? "is-bad" : ""}`}>
      <div className="ns-line">
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
        {children}
      </div>
      {typeof error === "string" && (
        <p className="ui-error" id={errorId}>
          {error}
        </p>
      )}
      {note && (
        <p className="ns-note" role="status">
          {note}
        </p>
      )}
    </div>
  );
}

export function TextRow({ label, error, required = false, onChange, ...input }) {
  const id = useId();
  return (
    <Row label={label} htmlFor={id} error={error} errorId={`${id}-error`}>
      <input
        id={id}
        type="text"
        autoComplete="off"
        placeholder={required ? "Required" : "Optional"}
        aria-required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={typeof error === "string" ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
        {...input}
      />
    </Row>
  );
}

export function BirthRow({ birth, error, onChange }) {
  const changeBirth = (changes) => onChange({ ...birth, ...changes });
  return (
    <Row label="Date of birth" error={error}>
      <div className="ns-birth" role="group" aria-label="Date of birth">
        <input
          aria-label="Day of birth"
          placeholder="Day"
          inputMode="numeric"
          autoComplete="off"
          maxLength={2}
          aria-invalid={error ? true : undefined}
          value={birth.day}
          onChange={(event) => changeBirth({ day: event.target.value })}
        />
        <CustomDropdown
          label="Month of birth"
          placeholder="Month"
          options={MONTHS}
          value={birth.month}
          invalid={Boolean(error)}
          onChange={(month) => changeBirth({ month })}
        />
        <input
          aria-label="Year of birth"
          placeholder="Year"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          aria-invalid={error ? true : undefined}
          value={birth.year}
          onChange={(event) => changeBirth({ year: event.target.value })}
        />
      </div>
    </Row>
  );
}

// Buttons to choose a photo, or take it away again
export function PhotoButtons({ hasPhoto, onChange }) {
  const inputRef = useRef(null);
  return (
    <div className="ns-photo-actions">
      <button type="button" className="ui-link" onClick={() => inputRef.current.click()}>
        {hasPhoto ? "Change photo" : "Add photo"}
      </button>
      {hasPhoto && (
        <button type="button" className="ui-link is-danger" onClick={() => onChange(null)}>
          Remove
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        aria-label="Photo"
        onChange={(event) => {
          const file = event.target.files[0];
          // Emptied so that the same file can be chosen again after "Remove"
          event.target.value = "";
          if (file) onChange(file);
        }}
      />
    </div>
  );
}

// errorOf(field) gives a message, or true when the field is only missing.
// classHint: what an empty class says.
// years: the years to choose from for the class. Not asked when there is only one.
export function StudentRows({
  student,
  classes,
  classHint = "Required",
  years = [],
  errorOf,
  onChange,
}) {
  const classFieldId = useId();
  const yearFieldId = useId();

  return (
    <>
      <TextRow
        label="First name"
        required
        maxLength={150}
        value={student.first_name}
        error={errorOf("first_name")}
        onChange={(value) => onChange({ first_name: value })}
      />
      <TextRow
        label="Last name"
        required
        maxLength={150}
        value={student.last_name}
        error={errorOf("last_name")}
        onChange={(value) => onChange({ last_name: value })}
      />
      <Row label="Gender" error={errorOf("gender")}>
        <Segments
          className="ns-gender"
          label="Gender"
          options={GENDERS}
          value={student.gender}
          onChange={(gender) => onChange({ gender })}
        />
      </Row>
      <Row label="Class" htmlFor={classFieldId} error={errorOf("classId")}>
        <CustomDropdown
          id={classFieldId}
          label="Class"
          placeholder={classHint}
          options={classes.map(({ id, name }) => ({ value: id, label: name }))}
          value={student.classId}
          invalid={Boolean(errorOf("classId"))}
          onChange={(value) => onChange({ classId: value })}
        />
      </Row>
      {years.length > 1 && (
        <Row
          label="Year"
          htmlFor={yearFieldId}
          note={years.find(({ value }) => value === student.yearId)?.note}
        >
          <CustomDropdown
            id={yearFieldId}
            label="Year"
            options={years}
            value={student.yearId}
            onChange={(yearId) => onChange({ yearId })}
          />
        </Row>
      )}
      <TextRow
        label="Admission number"
        required
        maxLength={20}
        value={student.admission_number}
        error={errorOf("admission_number")}
        onChange={(value) => onChange({ admission_number: value })}
      />
      <BirthRow
        birth={student.birth}
        error={errorOf("birth")}
        onChange={(birth) => onChange({ birth })}
      />
      <TextRow
        label="Residence"
        maxLength={255}
        value={student.residence}
        error={errorOf("residence")}
        onChange={(value) => onChange({ residence: value })}
      />
      <TextRow
        label="Student’s phone"
        type="tel"
        maxLength={20}
        value={student.phone_number}
        error={errorOf("phone_number")}
        onChange={(value) => onChange({ phone_number: value })}
      />
    </>
  );
}

export function GuardianRows({ guardian, errorOf, onChange }) {
  const relationshipId = useId();
  const known =
    !guardian.relationship ||
    RELATIONSHIPS.some(({ value }) => value === guardian.relationship);
  // Keeps one that was typed in before there was a list to choose from
  const relationships = known
    ? RELATIONSHIPS
    : [
        { value: guardian.relationship, label: guardian.relationship },
        ...RELATIONSHIPS,
      ];

  return (
    <>
      <TextRow
        label="Full name"
        required
        maxLength={100}
        value={guardian.name}
        error={errorOf("name")}
        onChange={(name) => onChange({ name })}
      />
      <Row label="Relationship" htmlFor={relationshipId} error={errorOf("relationship")}>
        <CustomDropdown
          id={relationshipId}
          label="Relationship"
          placeholder="Required"
          options={relationships}
          value={guardian.relationship}
          invalid={Boolean(errorOf("relationship"))}
          onChange={(relationship) => onChange({ relationship })}
        />
      </Row>
      <TextRow
        label="Phone number"
        type="tel"
        required
        maxLength={20}
        value={guardian.phone_number}
        error={errorOf("phone_number")}
        onChange={(value) => onChange({ phone_number: value })}
      />
      <TextRow
        label="Email"
        type="email"
        maxLength={254}
        value={guardian.email}
        error={errorOf("email")}
        onChange={(email) => onChange({ email })}
      />
    </>
  );
}
