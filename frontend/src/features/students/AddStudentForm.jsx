import { useState } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Busy from "../../components/Busy";
import api from "../../api/axios";
import PhotoField from "./PhotoField";
import { GuardianRows, StudentRows } from "./StudentRows";
import { EMPTY_STUDENT, readErrors, toFormData } from "./studentForm";
import useStudentForm from "./useStudentForm";

function GuardianCard({ title, guardian, errorOf, onChange, onRemove }) {
  const { t } = useTranslation();
  return (
    <section className="ui-card ns-card" aria-label={title}>
      <div className="ns-card-head">
        <h2 className="ui-heading">{title}</h2>
        {onRemove && (
          <button type="button" className="ui-link is-danger" onClick={onRemove}>
            {t("common.remove")}
          </button>
        )}
      </div>
      <GuardianRows guardian={guardian} errorOf={errorOf} onChange={onChange} />
    </section>
  );
}

// classId and yearId: what is chosen already
function AddStudentForm({ classes, years, classId, yearId, onCreated }) {
  const { t } = useTranslation();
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
    note = t("students.fieldsMissing", { count: missing.count });
  }

  return (
    <form className="ns-form" ref={formRef} noValidate onSubmit={handleSubmit}>
      <header className="ns-bar">
        <h1 className="ui-title">{t("nav.newStudent")}</h1>
        <div className="ui-actions">
          <p className="ui-error" role="status">
            {note}
          </p>
          <Link className="ui-button" to="/students">
            {t("common.cancel")}
          </Link>
          <button
            type="submit"
            className="ui-button is-primary"
            disabled={busy}
            aria-busy={busy}
          >
            <Busy on={busy} text={t("common.adding")}>
              {t("students.add")}
            </Busy>
          </button>
        </div>
      </header>

      <div className="ns-columns">
        <section className="ui-card ns-card" aria-label={t("common.student")}>
          <PhotoField
            person={student}
            placeholder={t("common.student")}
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
              title={
                student.guardians.length > 1
                  ? t("students.guardianNumber", { number: index + 1 })
                  : t("profile.relationships.guardian")
              }
              guardian={guardian}
              errorOf={guardianErrorOf(guardian.key)}
              onChange={(changes) => changeGuardian(guardian.key, changes)}
              onRemove={index > 0 ? () => removeGuardian(guardian.key) : undefined}
            />
          ))}
          <button type="button" className="ns-more" onClick={addGuardian}>
            <Plus size={20} aria-hidden="true" />
            {t("students.addGuardianMore")}
          </button>
        </div>
      </div>
    </form>
  );
}

export default AddStudentForm;
