import { useId, useState } from "react";
import { Check } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import CustomDropdown from "../../components/CustomDropdown";
import PhotoField from "../students/PhotoField";
import { Row } from "../students/StudentRows";
import { readErrors } from "../students/studentForm";
import useStudentForm from "../students/useStudentForm";
import TeacherRows from "./TeacherRows";
import { REQUIRED, TEXT_FIELDS, findWrong, toFormData } from "./teacherForm";
import "../students/AddStudent.css";
import "./NewTeacher.css";

const EMPTY_TEACHER = {
  ...Object.fromEntries(TEXT_FIELDS.map((field) => [field, ""])),
  birth: { day: "", month: "", year: "" },
  photo: undefined,
  classId: "",
  teaches: [], // { subject, school_class }
  guardians: [], // only students have them
};

const toNewFormData = (teacher) => {
  const data = toFormData(teacher);
  if (teacher.classId) data.append("class_teacher_of", teacher.classId);
  data.append("teaches", JSON.stringify(teacher.teaches));
  return data;
};

// "Ian Mwangi" becomes "Ian M."
const shortName = (name) => {
  const [first, ...others] = name.split(" ");
  const last = others.at(-1);
  return last ? `${first} ${last[0]}.` : first;
};

// Every subject and class. One that already has a teacher shows who it is.
function TeachesTable({ subjects, classes, isPicked, onToggle }) {
  const { t } = useTranslation();
  return (
    <div className="nt-table-wrap" tabIndex={0} role="region" aria-labelledby="nt-teaches">
      <table className="nt-table" aria-labelledby="nt-teaches">
        <thead>
          <tr>
            <th scope="col">{t("teachers.subject")}</th>
            {classes.map(({ id, name }) => (
              <th key={id} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {subjects.map((subject) => (
            <tr key={subject.id}>
              <th scope="row">{subject.name}</th>
              {classes.map(({ id, name }) => {
                const teacher = subject.classes.find((one) => one.id === id)?.teacher_name;
                return (
                  <td key={id}>
                    {teacher ? (
                      <span title={teacher}>{shortName(teacher)}</span>
                    ) : (
                      <button
                        type="button"
                        role="checkbox"
                        className="nt-check"
                        aria-checked={isPicked(subject.id, id)}
                        aria-label={`${subject.name}, ${name}`}
                        onClick={() => onToggle(subject.id, id)}
                      >
                        <span>
                          <Check size={14} strokeWidth={3} aria-hidden="true" />
                        </span>
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// classes: [{ id, name, teacher }], where teacher is the name of its class teacher, if any
function NewTeacherForm({ classes, subjects, onCreated }) {
  const { t } = useTranslation();
  const {
    student: teacher,
    errors,
    missing,
    formRef,
    errorOf,
    change,
    check,
    fail,
  } = useStudentForm(EMPTY_TEACHER, REQUIRED, findWrong);
  const [busy, setBusy] = useState(false);
  const classFieldId = useId();

  const isPicked = (subjectId, classId) =>
    teacher.teaches.some((one) => one.subject === subjectId && one.school_class === classId);

  const toggle = (subjectId, classId) => {
    change({
      teaches: isPicked(subjectId, classId)
        ? teacher.teaches.filter(
            (one) => one.subject !== subjectId || one.school_class !== classId,
          )
        : [...teacher.teaches, { subject: subjectId, school_class: classId }],
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy || !check()) return;
    setBusy(true);
    try {
      const { data } = await api.post("/teachers/", toNewFormData(teacher));
      onCreated(data);
    } catch (requestError) {
      fail(readErrors(requestError, [], t("teachers.notAdded")));
      setBusy(false);
    }
  };

  const chosen = teacher.teaches.length;

  return (
    <form
      className="ui-panes is-loaded nt-page ns-form"
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
    >
      <header className="nt-head">
        <h1>{t("teachers.new")}</h1>
        <div>
          <p className="ui-error" role="status">
            {errors.form}
          </p>
          <Link className="ui-button is-beside-new" to="/teachers">
            {t("common.cancel")}
          </Link>
          <button
            type="submit"
            className="ui-button is-primary is-beside-new"
            disabled={busy || missing.count > 0}
            aria-busy={busy}
          >
            <Busy on={busy} text={t("common.adding")}>
              {t("teachers.add")}
            </Busy>
          </button>
        </div>
      </header>

      <div className="nt-columns">
        <section aria-label={t("profile.details")}>
          <PhotoField
            person={teacher}
            placeholder={t("teachers.new")}
            error={errors.photo}
            onChange={(photo) => change({ photo })}
          />
          <TeacherRows teacher={teacher} errorOf={errorOf} onChange={change} />
        </section>

        <section aria-label={t("teachers.classesAndSubjects")}>
          <Row label={t("teachers.classTeacherOf")} htmlFor={classFieldId}>
            <CustomDropdown
              id={classFieldId}
              label={t("teachers.classTeacherOf")}
              options={[
                { value: "", label: t("common.none") },
                ...classes.map(({ id, name, teacher: other }) => ({
                  value: id,
                  label: other ? `${name}, ${other}` : name,
                  disabled: Boolean(other),
                })),
              ]}
              value={teacher.classId}
              onChange={(classId) => change({ classId })}
            />
          </Row>
          {classes.length > 0 && subjects.length > 0 && (
            <>
              <div className="nt-teaches">
                <h2 id="nt-teaches">{t("profile.teaches")}</h2>
                <span className="ui-soft" role="status">
                  {chosen > 0 && t("teachers.chosen", { count: chosen })}
                </span>
              </div>
              <TeachesTable
                subjects={subjects}
                classes={classes}
                isPicked={isPicked}
                onToggle={toggle}
              />
            </>
          )}
        </section>
      </div>
    </form>
  );
}

export default NewTeacherForm;
