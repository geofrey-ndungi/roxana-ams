import { useId, useRef } from "react";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import CustomDropdown from "../../components/CustomDropdown";
import Segments from "../../components/Segments";
import { GENDERS, RELATIONSHIPS, months } from "./studentForm";
import { relationshipWord } from "../../utils/person";
import { withWords } from "../../i18n/words";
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
  const { t } = useTranslation();
  const id = useId();
  return (
    <Row label={label} htmlFor={id} error={error} errorId={`${id}-error`}>
      <input
        id={id}
        type="text"
        autoComplete="off"
        placeholder={required ? t("password.required") : t("common.optional")}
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
  const { t } = useTranslation();
  const changeBirth = (changes) => onChange({ ...birth, ...changes });
  return (
    <Row label={t("profile.dateOfBirth")} error={error}>
      <div className="ns-birth" role="group" aria-label={t("profile.dateOfBirth")}>
        <input
          aria-label={t("students.dayOfBirth")}
          placeholder={t("students.day")}
          inputMode="numeric"
          autoComplete="off"
          maxLength={2}
          aria-invalid={error ? true : undefined}
          value={birth.day}
          onChange={(event) => changeBirth({ day: event.target.value })}
        />
        <CustomDropdown
          label={t("students.monthOfBirth")}
          placeholder={t("students.month")}
          options={months()}
          value={birth.month}
          invalid={Boolean(error)}
          onChange={(month) => changeBirth({ month })}
        />
        <input
          aria-label={t("students.yearOfBirth")}
          placeholder={t("common.year")}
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
  const { t } = useTranslation();
  const inputRef = useRef(null);
  return (
    <div className="ns-photo-actions">
      <button type="button" className="ui-link" onClick={() => inputRef.current.click()}>
        {hasPhoto ? t("students.changePhoto") : t("students.addPhoto")}
      </button>
      {hasPhoto && (
        <button type="button" className="ui-link is-danger" onClick={() => onChange(null)}>
          {t("common.remove")}
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        aria-label={t("students.photo")}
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
  classHint = i18next.t("password.required"),
  years = [],
  errorOf,
  onChange,
}) {
  const { t } = useTranslation();
  const classFieldId = useId();
  const yearFieldId = useId();

  return (
    <>
      <TextRow
        label={t("students.firstName")}
        required
        maxLength={150}
        value={student.first_name}
        error={errorOf("first_name")}
        onChange={(value) => onChange({ first_name: value })}
      />
      <TextRow
        label={t("students.lastName")}
        required
        maxLength={150}
        value={student.last_name}
        error={errorOf("last_name")}
        onChange={(value) => onChange({ last_name: value })}
      />
      <Row label={t("profile.gender")} error={errorOf("gender")}>
        <Segments
          className="ns-gender"
          label={t("profile.gender")}
          options={withWords(GENDERS)}
          value={student.gender}
          onChange={(gender) => onChange({ gender })}
        />
      </Row>
      <Row label={t("common.class")} htmlFor={classFieldId} error={errorOf("classId")}>
        <CustomDropdown
          id={classFieldId}
          label={t("common.class")}
          placeholder={classHint}
          options={classes.map(({ id, name }) => ({ value: id, label: name }))}
          value={student.classId}
          invalid={Boolean(errorOf("classId"))}
          onChange={(value) => onChange({ classId: value })}
        />
      </Row>
      {years.length > 1 && (
        <Row
          label={t("common.year")}
          htmlFor={yearFieldId}
          note={years.find(({ value }) => value === student.yearId)?.note}
        >
          <CustomDropdown
            id={yearFieldId}
            label={t("common.year")}
            options={years}
            value={student.yearId}
            onChange={(yearId) => onChange({ yearId })}
          />
        </Row>
      )}
      <TextRow
        label={t("profile.admissionNumber")}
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
        label={t("profile.residence")}
        maxLength={255}
        value={student.residence}
        error={errorOf("residence")}
        onChange={(value) => onChange({ residence: value })}
      />
      <TextRow
        label={t("students.studentPhone")}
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
  const { t } = useTranslation();
  const relationshipId = useId();
  // Keeps one that was typed in before there was a list to choose from
  const known = !guardian.relationship || RELATIONSHIPS.includes(guardian.relationship);
  const relationships = known ? RELATIONSHIPS : [guardian.relationship, ...RELATIONSHIPS];

  return (
    <>
      <TextRow
        label={t("students.fullName")}
        required
        maxLength={100}
        value={guardian.name}
        error={errorOf("name")}
        onChange={(name) => onChange({ name })}
      />
      <Row
        label={t("students.relationship")}
        htmlFor={relationshipId}
        error={errorOf("relationship")}
      >
        <CustomDropdown
          id={relationshipId}
          label={t("students.relationship")}
          placeholder={t("password.required")}
          options={relationships.map((value) => ({ value, label: relationshipWord(value) }))}
          value={guardian.relationship}
          invalid={Boolean(errorOf("relationship"))}
          onChange={(relationship) => onChange({ relationship })}
        />
      </Row>
      <TextRow
        label={t("students.phoneNumber")}
        type="tel"
        required
        maxLength={20}
        value={guardian.phone_number}
        error={errorOf("phone_number")}
        onChange={(value) => onChange({ phone_number: value })}
      />
      <TextRow
        label={t("profile.email")}
        type="email"
        maxLength={254}
        value={guardian.email}
        error={errorOf("email")}
        onChange={(email) => onChange({ email })}
      />
    </>
  );
}
