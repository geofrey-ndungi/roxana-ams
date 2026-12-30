import { useEffect, useId, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../../api/axios";
import CustomDropdown from "../../components/CustomDropdown";
import Segments from "../../components/Segments";
import {
  EMPTY_GUARDIAN,
  EMPTY_STUDENT,
  birthDate,
  findMissing,
  readErrors,
  toFormData,
} from "./newStudent";

const GENDERS = [
  { value: "MALE", label: "Boy" },
  { value: "FEMALE", label: "Girl" },
];

const MONTHS = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: new Date(Date.UTC(2024, index, 1)).toLocaleDateString("en-GB", {
    month: "long",
    timeZone: "UTC",
  }),
}));

const RELATIONSHIPS = [
  "Mother",
  "Father",
  "Grandparent",
  "Aunt or uncle",
  "Brother or sister",
  "Other",
].map((name) => ({ value: name, label: name }));

// One line of a card: the name on the left, what you fill in on the right.
// "error" is a message, or true when the field is only missing.
function Row({ label, htmlFor, error, errorId, children }) {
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
    </div>
  );
}

function TextRow({ label, error, required = false, onChange, ...input }) {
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

function PhotoField({ student, error, onChange }) {
  const inputRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const names = [student.first_name.trim(), student.last_name.trim()].filter(Boolean);

  // The browser keeps the picture in memory until its address is given back
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const choose = (file) => {
    onChange(file);
    setPreview(file ? URL.createObjectURL(file) : null);
  };

  let face = (
    <span className="ns-face" aria-hidden="true">
      <svg width="46" height="46" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="12" cy="8" r="4.2" />
        <path d="M3.8 21c0-4.7 3.4-7.5 8.2-7.5s8.2 2.8 8.2 7.5z" />
      </svg>
    </span>
  );
  if (preview) face = <img className="ns-face" src={preview} alt="" />;
  else if (names.length) {
    face = (
      <span className="ns-face has-name" aria-hidden="true">
        {names.map((name) => [...name][0].toUpperCase()).join("")}
      </span>
    );
  }

  return (
    <div className="ns-photo">
      {face}
      <div>
        <h2 className="ui-heading">{names.join(" ") || "Student"}</h2>
        <div className="ns-photo-actions">
          <button
            type="button"
            className="ui-link"
            onClick={() => inputRef.current.click()}
          >
            {preview ? "Change photo" : "Add photo"}
          </button>
          {preview && (
            <button
              type="button"
              className="ui-link is-danger"
              onClick={() => choose(null)}
            >
              Remove
            </button>
          )}
        </div>
        {error && <p className="ui-error">{error}</p>}
      </div>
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
          if (file) choose(file);
        }}
      />
    </div>
  );
}

function GuardianCard({ title, guardian, errorOf, onChange, onRemove }) {
  const relationshipId = useId();
  return (
    <section className="ui-card ns-card" aria-label={title}>
      <div className="ns-card-head">
        <h2 className="ui-heading">{title}</h2>
        {onRemove && (
          <button type="button" className="ui-link is-danger" onClick={onRemove}>
            Remove
          </button>
        )}
      </div>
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
          options={RELATIONSHIPS}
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
    </section>
  );
}

// yearId: the academic year the student is enrolled in
function AddStudentForm({ classes, yearId, classId, onCreated }) {
  const [student, setStudent] = useState({ ...EMPTY_STUDENT, classId });
  // Messages about what was filled in. Empty fields are worked out below.
  const [errors, setErrors] = useState({});
  // Counts the failed tries. Nothing turns red before the first one.
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);
  const nextKey = useRef(1);
  const classFieldId = useId();

  const missing = findMissing(student);
  const errorOf = (field) =>
    errors[field] || (tries > 0 && missing.fields.includes(field));

  const change = (changes) => {
    setStudent((current) => ({ ...current, ...changes }));
    setErrors((current) => {
      const rest = { ...current };
      ["form", ...Object.keys(changes)].forEach((field) => delete rest[field]);
      return rest;
    });
  };

  const changeBirth = (changes) => change({ birth: { ...student.birth, ...changes } });

  const changeGuardian = (key, changes) => {
    setStudent((current) => ({
      ...current,
      guardians: current.guardians.map((guardian) =>
        guardian.key === key ? { ...guardian, ...changes } : guardian,
      ),
    }));
    setErrors((current) => {
      const own = { ...current.guardians?.[key] };
      Object.keys(changes).forEach((field) => delete own[field]);
      return {
        ...current,
        form: undefined,
        guardians: { ...current.guardians, [key]: own },
      };
    });
  };

  // Puts the cursor on the first thing to correct
  useEffect(() => {
    if (tries === 0) return;
    const field = formRef.current.querySelector(
      '[aria-invalid="true"], .is-bad .ui-segments button',
    );
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }, [tries]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const birthIsWrong = birthDate(student.birth) === null;
    if (missing.count || birthIsWrong) {
      setErrors(birthIsWrong ? { birth: "Enter a full, real date." } : {});
      setTries(tries + 1);
      return;
    }

    setBusy(true);
    setErrors({});
    try {
      const { data } = await api.post("/students/", toFormData(student, yearId));
      onCreated(data, student.classId);
    } catch (requestError) {
      setErrors(readErrors(requestError, student.guardians));
      setTries(tries + 1);
      setBusy(false);
    }
  };

  let note = errors.form;
  if (!note && tries > 0 && missing.count) {
    note = `${missing.count} ${missing.count === 1 ? "field" : "fields"} missing`;
  }

  return (
    <form className="ns-form" ref={formRef} noValidate onSubmit={handleSubmit}>
      <header className="ns-bar">
        <h1 className="ui-title">New student</h1>
        <div className="ui-actions">
          <p className="ui-error" role="status">
            {note}
          </p>
          <Link className="ui-button" to="/students">
            Cancel
          </Link>
          <button
            type="submit"
            className="ui-button is-primary"
            disabled={busy}
            aria-busy={busy}
          >
            {busy ? "Adding…" : "Add student"}
          </button>
        </div>
      </header>

      <div className="ns-columns">
        <section className="ui-card ns-card" aria-label="Student">
          <PhotoField
            student={student}
            error={errors.photo}
            onChange={(photo) => change({ photo })}
          />
          <TextRow
            label="First name"
            required
            maxLength={150}
            value={student.first_name}
            error={errorOf("first_name")}
            onChange={(value) => change({ first_name: value })}
          />
          <TextRow
            label="Last name"
            required
            maxLength={150}
            value={student.last_name}
            error={errorOf("last_name")}
            onChange={(value) => change({ last_name: value })}
          />
          <Row label="Gender" error={errorOf("gender")}>
            <Segments
              className="ns-gender"
              label="Gender"
              options={GENDERS}
              value={student.gender}
              onChange={(gender) => change({ gender })}
            />
          </Row>
          <Row label="Class" htmlFor={classFieldId} error={errorOf("classId")}>
            <CustomDropdown
              id={classFieldId}
              label="Class"
              placeholder="Required"
              options={classes.map(({ id, name }) => ({ value: id, label: name }))}
              value={student.classId}
              invalid={Boolean(errorOf("classId"))}
              onChange={(value) => change({ classId: value })}
            />
          </Row>
          <TextRow
            label="Admission number"
            required
            maxLength={20}
            value={student.admission_number}
            error={errorOf("admission_number")}
            onChange={(value) => change({ admission_number: value })}
          />
          <Row label="Date of birth" error={errors.birth}>
            <div className="ns-birth" role="group" aria-label="Date of birth">
              <input
                aria-label="Day of birth"
                placeholder="Day"
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                aria-invalid={errors.birth ? true : undefined}
                value={student.birth.day}
                onChange={(event) => changeBirth({ day: event.target.value })}
              />
              <CustomDropdown
                label="Month of birth"
                placeholder="Month"
                options={MONTHS}
                value={student.birth.month}
                invalid={Boolean(errors.birth)}
                onChange={(month) => changeBirth({ month })}
              />
              <input
                aria-label="Year of birth"
                placeholder="Year"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                aria-invalid={errors.birth ? true : undefined}
                value={student.birth.year}
                onChange={(event) => changeBirth({ year: event.target.value })}
              />
            </div>
          </Row>
          <TextRow
            label="Residence"
            maxLength={255}
            value={student.residence}
            error={errors.residence}
            onChange={(value) => change({ residence: value })}
          />
          <TextRow
            label="Student’s phone"
            type="tel"
            maxLength={20}
            value={student.phone_number}
            error={errors.phone_number}
            onChange={(value) => change({ phone_number: value })}
          />
        </section>

        <div className="ui-stack">
          {student.guardians.map((guardian, index) => (
            <GuardianCard
              key={guardian.key}
              title={student.guardians.length > 1 ? `Guardian ${index + 1}` : "Guardian"}
              guardian={guardian}
              errorOf={(field) =>
                errors.guardians?.[guardian.key]?.[field] ||
                (tries > 0 && missing.guardians[guardian.key].includes(field))
              }
              onChange={(changes) => changeGuardian(guardian.key, changes)}
              onRemove={
                index > 0
                  ? () =>
                      setStudent((current) => ({
                        ...current,
                        guardians: current.guardians.filter(
                          ({ key }) => key !== guardian.key,
                        ),
                      }))
                  : undefined
              }
            />
          ))}
          <button
            type="button"
            className="ns-more"
            onClick={() => {
              const key = nextKey.current++;
              setStudent((current) => ({
                ...current,
                guardians: [...current.guardians, { ...EMPTY_GUARDIAN, key }],
              }));
            }}
          >
            <Plus size={20} aria-hidden="true" />
            Add another guardian
          </button>
        </div>
      </div>
    </form>
  );
}

export default AddStudentForm;
