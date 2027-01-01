import { useId, useRef, useState } from "react";
import api from "../../api/axios";
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import "./EditClassDialog.css";

// Changes the name of a class, and who its class teacher is.
function EditClassDialog({ schoolClass, classes, teachers, onSaved, onClose }) {
  const formId = useId();
  const nameRef = useRef(null);
  const [name, setName] = useState(schoolClass.name);
  const [teacherId, setTeacherId] = useState(String(schoolClass.class_teacher ?? ""));
  const [error, setError] = useState({});
  const [saving, setSaving] = useState(false);
  const isSame =
    name.trim() === schoolClass.name &&
    teacherId === String(schoolClass.class_teacher ?? "");

  // "Janet Moraa, Grade 7" for someone who already has another class
  const teacherLabel = (teacher) => {
    const others = classes
      .filter((item) => item.class_teacher === teacher.id && item.id !== schoolClass.id)
      .map((item) => item.name);
    return [teacher.name, ...others].join(", ");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSame || saving) return;
    if (!name.trim()) {
      // The row turns red, and its field says "Required".
      setName("");
      setError({ name: true });
      nameRef.current.focus();
      return;
    }
    setSaving(true);
    setError({});
    try {
      const { data } = await api.patch(`/school-classes/${schoolClass.id}/`, {
        name: name.trim(),
        class_teacher: teacherId ? Number(teacherId) : null,
      });
      onSaved(data);
    } catch (requestError) {
      const { status, data } = requestError.response || {};
      if (!status) {
        setError({
          form: "Couldn’t reach the server. Check your connection and try again.",
        });
      } else if (data?.name) {
        const taken = classes.some(
          (item) =>
            item.id !== schoolClass.id &&
            item.name.toLowerCase() === name.trim().toLowerCase(),
        );
        setError({
          name: taken ? "Another class already has this name." : [data.name].flat()[0],
        });
      } else {
        setError({ form: "The changes were not saved. Please try again." });
      }
      setSaving(false);
    }
  };

  const nameId = `${formId}-name`;
  const teacherFieldId = `${formId}-teacher`;
  const errorId = `${formId}-error`;
  const message = error.form || (typeof error.name === "string" && error.name);

  return (
    <Dialog
      bare
      size="sheet"
      className="edit-class"
      title="Edit class"
      canClose={!saving}
      closeOnBackdrop={false}
      onClose={onClose}
    >
      <form noValidate onSubmit={handleSubmit}>
        <header className="sheet-head">
          <button type="button" className="ui-link" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <h2>Edit class</h2>
          <button
            type="submit"
            className="ui-link"
            disabled={isSame || saving}
            aria-busy={saving}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </header>
        <div className="ec-body">
          <section className="sheet-group" aria-label="Class">
            <div className={`sheet-row ${error.name ? "is-bad" : ""}`}>
              <label htmlFor={nameId}>Name</label>
              <input
                ref={nameRef}
                id={nameId}
                type="text"
                aria-required
                maxLength={50}
                autoComplete="off"
                placeholder="Required"
                value={name}
                aria-invalid={Boolean(error.name)}
                aria-describedby={message ? errorId : undefined}
                onChange={(event) => {
                  setName(event.target.value);
                  setError({});
                }}
              />
            </div>
            <div className="sheet-row">
              <label htmlFor={teacherFieldId}>Class teacher</label>
              <CustomDropdown
                id={teacherFieldId}
                label="Class teacher"
                value={teacherId}
                onChange={(value) => {
                  setTeacherId(value);
                  setError({});
                }}
                options={[
                  { value: "", label: "None" },
                  ...teachers.map((teacher) => ({
                    value: String(teacher.id),
                    label: teacherLabel(teacher),
                  })),
                ]}
              />
            </div>
          </section>
          {message && (
            <p className="ui-error" id={errorId} role="alert">
              {message}
            </p>
          )}
        </div>
      </form>
    </Dialog>
  );
}

export default EditClassDialog;
