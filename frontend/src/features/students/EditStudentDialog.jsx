import { useEffect, useState } from "react";
import api from "../../api/axios";
import AlertDialog from "../../components/AlertDialog";
import Avatar from "../../components/Avatar";
import Dialog from "../../components/Dialog";
import { GuardianRows, PhotoButtons, StudentRows } from "./StudentRows";
import { REQUIRED, readErrors, toFormData } from "./studentForm";
import useStudentForm from "./useStudentForm";
import "./EditStudentDialog.css";

// "2014-03-05" becomes { day: "5", month: "3", year: "2014" }
const splitBirth = (iso) => {
  const [year, month, day] = (iso || "").split("-");
  return {
    day: day ? String(Number(day)) : "",
    month: month ? String(Number(month)) : "",
    year: year || "",
  };
};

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
  const [before] = useState(() => toForm(saved));
  const hasClass = Boolean(before.classId);
  const {
    student,
    errors,
    formRef,
    errorOf,
    guardianErrorOf,
    change,
    changeGuardian,
    addGuardian,
    removeGuardian,
    check,
    fail,
  } = useStudentForm(
    before,
    // Someone who isn't enrolled this year can still be edited
    hasClass ? REQUIRED : REQUIRED.filter((field) => field !== "classId"),
  );
  const [classes, setClasses] = useState(() =>
    hasClass ? [{ id: before.classId, name: saved.school_class }] : [],
  );
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);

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

  // The browser keeps the picture in memory until its address is given back
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const choosePhoto = (file) => {
    // Taking away a photo that was never saved is the same as not touching it
    change({ photo: file ?? (saved.photo ? null : undefined) });
    setPreview(file ? URL.createObjectURL(file) : null);
  };

  const isSame =
    student.photo === undefined && JSON.stringify(student) === JSON.stringify(before);
  const photo = student.photo === undefined ? saved.photo : preview;
  const { guardians } = student;

  const leave = () => {
    if (saving) return;
    if (isSame) onClose();
    else setAsking(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || isSame || !check()) return;

    setSaving(true);
    try {
      const { data } = await api.patch(
        `/students/${saved.id}/profile/`,
        toFormData(student),
      );
      onSaved(data);
    } catch (requestError) {
      fail(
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
    <>
      <Dialog
        bare
        size="sheet"
        title="Edit student"
        className="edit-student"
        canClose={!saving}
        closeOnBackdrop={false}
        onClose={leave}
      >
        <form className="ns-form" ref={formRef} noValidate onSubmit={handleSubmit}>
          <header className="sheet-head">
            <button type="button" className="ui-link" disabled={saving} onClick={leave}>
              Cancel
            </button>
            <h2>Edit student</h2>
            <button
              type="submit"
              className="ui-link"
              disabled={isSame || saving}
              aria-busy={saving}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </header>
          {errors.form && (
            <p className="ui-error es-error" role="alert">
              {errors.form}
            </p>
          )}

          <div className="es-body">
            <div className="es-photo">
              <Avatar
                name={`${student.first_name} ${student.last_name}`}
                photo={photo}
                size="large"
              />
              <PhotoButtons hasPhoto={Boolean(photo)} onChange={choosePhoto} />
              {errors.photo && (
                <p className="ui-error" role="alert">
                  {errors.photo}
                </p>
              )}
            </div>

            <section className="es-group" aria-label="Student">
              <StudentRows
                student={student}
                classes={classes}
                classHint={hasClass ? "Required" : "Not enrolled this year"}
                errorOf={errorOf}
                onChange={change}
              />
            </section>

            {guardians.map((guardian, index) => {
              const title = guardians.length > 1 ? `Guardian ${index + 1}` : "Guardian";
              return (
                <section key={guardian.key} aria-label={title}>
                  <div className="es-group-head">
                    <h3>{title}</h3>
                    {guardians.length > 1 && (
                      <button
                        type="button"
                        className="ui-link is-danger"
                        onClick={() => removeGuardian(guardian.key)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="es-group">
                    <GuardianRows
                      guardian={guardian}
                      errorOf={guardianErrorOf(guardian.key)}
                      onChange={(changes) => changeGuardian(guardian.key, changes)}
                    />
                  </div>
                </section>
              );
            })}
            <button type="button" className="es-more" onClick={addGuardian}>
              {guardians.length ? "Add another guardian" : "Add a guardian"}
            </button>
          </div>
        </form>
      </Dialog>

      {asking && (
        <AlertDialog
          title="Discard changes?"
          left={{ label: "Discard", onClick: onClose, isDanger: true }}
          right={{ label: "Keep editing", onClick: () => setAsking(false) }}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}

export default EditStudentDialog;
