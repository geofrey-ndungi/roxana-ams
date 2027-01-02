import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import EditPersonDialog from "./EditPersonDialog";
import { GuardianRows, StudentRows } from "./StudentRows";
import { REQUIRED, splitBirth, toFormData } from "./studentForm";
import useStudentForm from "./useStudentForm";

// What the server knows, in the shape of the form
const toForm = (student) => ({
  first_name: student.first_name || "",
  last_name: student.last_name || "",
  admission_number: student.admission_number || "",
  gender: student.gender_code || "",
  birth: splitBirth(student.date_of_birth),
  residence: student.residence || "",
  phone_number: student.phone_number || "",
  photo: undefined, // not touched yet
  // Last year's class says nothing about this year
  classId:
    student.school_class && !student.is_past_class
      ? String(student.school_class_id)
      : "",
  guardians: student.guardians.map((guardian, key) => ({ ...guardian, key })),
});

function EditStudentDialog({ student: saved, onSaved, onClose }) {
  const { t } = useTranslation();
  const [before] = useState(() => toForm(saved));
  const hasClass = Boolean(before.classId);
  const form = useStudentForm(
    before,
    // Someone who isn't enrolled this year can still be edited
    hasClass ? REQUIRED : REQUIRED.filter((field) => field !== "classId"),
  );
  const {
    student,
    errorOf,
    guardianErrorOf,
    change,
    changeGuardian,
    addGuardian,
    removeGuardian,
  } = form;
  const { guardians } = student;
  const [classes, setClasses] = useState(() =>
    hasClass ? [{ id: before.classId, name: saved.school_class }] : [],
  );

  useEffect(() => {
    let active = true;
    api
      .get("/school-classes/")
      .then(({ data }) => {
        if (active) {
          setClasses(data.map(({ id, name }) => ({ id: String(id), name })));
        }
      })
      // Everything but the class can still be edited
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    const { data } = await api.patch(`/students/${saved.id}/profile/`, toFormData(student));
    onSaved(data);
  };

  return (
    <EditPersonDialog
      title={t("students.edit")}
      savedPhoto={saved.photo}
      before={before}
      form={form}
      onSave={save}
      onClose={onClose}
    >
      <section className="ep-group" aria-label={t("common.student")}>
        <StudentRows
          student={student}
          classes={classes}
          classHint={hasClass ? t("password.required") : t("students.notEnrolled")}
          errorOf={errorOf}
          onChange={change}
        />
      </section>

      {guardians.map((guardian, index) => {
        const title =
          guardians.length > 1
            ? t("students.guardianNumber", { number: index + 1 })
            : t("profile.relationships.guardian");
        return (
          <section key={guardian.key} aria-label={title}>
            <div className="ep-group-head">
              <h3>{title}</h3>
              {guardians.length > 1 && (
                <button
                  type="button"
                  className="ui-link is-danger"
                  onClick={() => removeGuardian(guardian.key)}
                >
                  {t("common.remove")}
                </button>
              )}
            </div>
            <div className="ep-group">
              <GuardianRows
                guardian={guardian}
                errorOf={guardianErrorOf(guardian.key)}
                onChange={(changes) => changeGuardian(guardian.key, changes)}
              />
            </div>
          </section>
        );
      })}
      <button type="button" className="ep-more" onClick={addGuardian}>
        {guardians.length ? t("students.addGuardianMore") : t("students.addGuardian")}
      </button>
    </EditPersonDialog>
  );
}

export default EditStudentDialog;
