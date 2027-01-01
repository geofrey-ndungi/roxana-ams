import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../../api/axios";
import { GuardianRows, PhotoButtons, StudentRows } from "./StudentRows";
import { EMPTY_STUDENT, readErrors, toFormData } from "./studentForm";
import useStudentForm from "./useStudentForm";

function PhotoField({ student, error, onChange }) {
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
        <PhotoButtons hasPhoto={Boolean(preview)} onChange={choose} />
        {error && <p className="ui-error">{error}</p>}
      </div>
    </div>
  );
}

function GuardianCard({ title, guardian, errorOf, onChange, onRemove }) {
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
      <GuardianRows guardian={guardian} errorOf={errorOf} onChange={onChange} />
    </section>
  );
}

// classId and yearId: what is chosen already
function AddStudentForm({ classes, years, classId, yearId, onCreated }) {
  const {
    student,
    errors,
    tries,
    missing,
    formRef,
    errorOf,
    guardianErrorOf,
    change,
    changeGuardian,
    addGuardian,
    removeGuardian,
    check,
    fail,
  } = useStudentForm({ ...EMPTY_STUDENT, classId, yearId });
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!check()) return;

    setBusy(true);
    try {
      const details = toFormData(student);
      details.append("academic_year", student.yearId);
      const { data } = await api.post("/students/", details);
      onCreated(data, { classId: student.classId, yearId: student.yearId });
    } catch (requestError) {
      fail(readErrors(requestError, student.guardians));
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
          <StudentRows
            student={student}
            classes={classes}
            years={years}
            errorOf={errorOf}
            onChange={change}
          />
        </section>

        <div className="ui-stack">
          {student.guardians.map((guardian, index) => (
            <GuardianCard
              key={guardian.key}
              title={student.guardians.length > 1 ? `Guardian ${index + 1}` : "Guardian"}
              guardian={guardian}
              errorOf={guardianErrorOf(guardian.key)}
              onChange={(changes) => changeGuardian(guardian.key, changes)}
              onRemove={index > 0 ? () => removeGuardian(guardian.key) : undefined}
            />
          ))}
          <button type="button" className="ns-more" onClick={addGuardian}>
            <Plus size={20} aria-hidden="true" />
            Add another guardian
          </button>
        </div>
      </div>
    </form>
  );
}

export default AddStudentForm;
