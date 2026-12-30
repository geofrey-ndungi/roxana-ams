import { useId, useRef, useState } from "react";
import api from "../../api/axios";
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import Segments from "../../components/Segments";
import {
  EMPTY_GUARDIAN,
  GENDERS,
  MONTHS,
  RELATIONSHIPS,
  birthDate,
  readErrors,
} from "./newStudent";

// "2014-03-05" becomes { day: "5", month: "3", year: "2014" }
const splitBirth = (iso) => {
  const [year, month, day] = (iso || "").split("-");
  return {
    day: day ? String(Number(day)) : "",
    month: month ? String(Number(month)) : "",
    year: year || "",
  };
};

// Keeps a relationship that was typed in before there was a list to choose from
const relationshipsWith = (current) =>
  !current || RELATIONSHIPS.some(({ value }) => value === current)
    ? RELATIONSHIPS
    : [{ value: current, label: current }, ...RELATIONSHIPS];

// A label, whatever you fill in, and what is wrong with it.
function Field({ label, error, className = "", children }) {
  const id = useId();
  return (
    <div className={`ui-label ${className}`.trim()}>
      <label htmlFor={id}>{label}</label>
      {children(id, error ? `${id}-error` : undefined)}
      {error && (
        <p className="ui-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function TextField({ label, error, className, onChange, ...input }) {
  return (
    <Field label={label} error={error} className={className}>
      {(id, errorId) => (
        <input
          type="text"
          autoComplete="off"
          {...input}
          id={id}
          className="ui-field"
          aria-invalid={Boolean(error)}
          aria-describedby={errorId}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

function EditStudentDialog({ student, onSaved, onClose }) {
  const formId = useId();
  const [values, setValues] = useState(() => ({
    first_name: student.first_name || "",
    last_name: student.last_name || "",
    admission_number: student.admission_number || "",
    gender: student.gender_code || "",
    residence: student.residence || "",
    phone_number: student.phone_number || "",
    birth: splitBirth(student.date_of_birth),
  }));
  const [guardians, setGuardians] = useState(() =>
    student.guardians.map((guardian, key) => ({ ...guardian, key })),
  );
  const nextKey = useRef(student.guardians.length);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const change = (field) => (value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, form: undefined, [field]: undefined }));
  };

  const changeBirth = (part) => (value) =>
    change("birth")({ ...values.birth, [part]: value });

  const changeGuardian = (key, field) => (value) => {
    setGuardians((current) =>
      current.map((guardian) =>
        guardian.key === key ? { ...guardian, [field]: value } : guardian,
      ),
    );
    setErrors((current) => ({
      ...current,
      form: undefined,
      guardians: {
        ...current.guardians,
        [key]: { ...current.guardians?.[key], [field]: undefined },
      },
    }));
  };

  // What the browser can't check by itself
  const findErrors = () => {
    const found = {};
    if (birthDate(values.birth) === null) found.birth = "Enter a full, real date.";
    const unrelated = guardians.filter(({ relationship }) => !relationship);
    if (unrelated.length) {
      found.guardians = Object.fromEntries(
        unrelated.map(({ key }) => [key, { relationship: "Choose a relationship." }]),
      );
    }
    return found;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = findErrors();
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    const { birth, gender, ...details } = values;
    try {
      const { data } = await api.patch(`/students/${student.id}/profile/`, {
        ...details,
        ...(gender && { gender }),
        admission_number: details.admission_number.trim() || null,
        date_of_birth: birthDate(birth) || null,
        guardians: guardians.map(({ name, relationship, phone_number, email }) => ({
          name,
          relationship,
          phone_number,
          email,
        })),
      });
      onSaved(data);
    } catch (requestError) {
      setErrors(
        readErrors(
          requestError,
          guardians,
          "The changes were not saved. Please try again.",
        ),
      );
      setSaving(false);
    }
  };

  return (
    <Dialog
      title="Edit student"
      size="wide"
      canClose={!saving}
      closeOnBackdrop={false}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="ui-button"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            className="ui-button is-primary"
            disabled={saving}
            aria-busy={saving}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit}>
        <div className="es-fields">
          <TextField
            label="First name"
            required
            maxLength={150}
            value={values.first_name}
            error={errors.first_name}
            onChange={change("first_name")}
          />
          <TextField
            label="Last name"
            required
            maxLength={150}
            value={values.last_name}
            error={errors.last_name}
            onChange={change("last_name")}
          />
          <TextField
            label="Admission number"
            required={Boolean(student.admission_number)}
            maxLength={20}
            value={values.admission_number}
            error={errors.admission_number}
            onChange={change("admission_number")}
          />
          <div className="ui-label">
            <span>Gender</span>
            <Segments
              className="es-gender"
              label="Gender"
              options={GENDERS}
              value={values.gender}
              onChange={change("gender")}
            />
            {errors.gender && (
              <p className="ui-error" role="alert">
                {errors.gender}
              </p>
            )}
          </div>
          <Field label="Date of birth" error={errors.birth}>
            {(id, errorId) => (
              <div className="es-birth">
                <input
                  id={id}
                  className="ui-field"
                  aria-label="Day of birth"
                  placeholder="Day"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={2}
                  aria-invalid={Boolean(errors.birth)}
                  aria-describedby={errorId}
                  value={values.birth.day}
                  onChange={(event) => changeBirth("day")(event.target.value)}
                />
                <CustomDropdown
                  label="Month of birth"
                  placeholder="Month"
                  options={MONTHS}
                  value={values.birth.month}
                  invalid={Boolean(errors.birth)}
                  onChange={changeBirth("month")}
                />
                <input
                  className="ui-field"
                  aria-label="Year of birth"
                  placeholder="Year"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  aria-invalid={Boolean(errors.birth)}
                  value={values.birth.year}
                  onChange={(event) => changeBirth("year")(event.target.value)}
                />
              </div>
            )}
          </Field>
          <TextField
            label="Student’s phone"
            type="tel"
            maxLength={20}
            value={values.phone_number}
            error={errors.phone_number}
            onChange={change("phone_number")}
          />
          <TextField
            className="is-full"
            label="Residence"
            maxLength={255}
            value={values.residence}
            error={errors.residence}
            onChange={change("residence")}
          />
        </div>

        {guardians.map((guardian, index) => {
          const { key } = guardian;
          const title = guardians.length > 1 ? `Guardian ${index + 1}` : "Guardian";
          const field = (name) => ({
            value: guardian[name],
            error: errors.guardians?.[key]?.[name],
            onChange: changeGuardian(key, name),
          });
          const relationship = field("relationship");
          return (
            <section key={key} aria-label={title}>
              <div className="es-group">
                <h3>{title}</h3>
                <button
                  type="button"
                  className="ui-link"
                  onClick={() =>
                    setGuardians(guardians.filter((item) => item.key !== key))
                  }
                >
                  Remove
                </button>
              </div>
              <div className="es-fields">
                <TextField label="Full name" required maxLength={100} {...field("name")} />
                <Field label="Relationship" error={relationship.error}>
                  {(id) => (
                    <CustomDropdown
                      id={id}
                      label="Relationship"
                      placeholder="Choose"
                      options={relationshipsWith(relationship.value)}
                      value={relationship.value}
                      invalid={Boolean(relationship.error)}
                      onChange={relationship.onChange}
                    />
                  )}
                </Field>
                <TextField
                  label="Phone"
                  type="tel"
                  required
                  maxLength={20}
                  {...field("phone_number")}
                />
                <TextField label="Email" type="email" maxLength={254} {...field("email")} />
              </div>
            </section>
          );
        })}
        <button
          type="button"
          className="ui-link es-add"
          onClick={() =>
            setGuardians([...guardians, { ...EMPTY_GUARDIAN, key: nextKey.current++ }])
          }
        >
          {guardians.length ? "Add another guardian" : "Add a guardian"}
        </button>

        {errors.form && (
          <p className="ui-error" role="alert">
            {errors.form}
          </p>
        )}
      </form>
    </Dialog>
  );
}

export default EditStudentDialog;
