import { useId, useState } from "react";
import api from "../../api/axios";
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";

// Changes the name of a class, and who its class teacher is.
function EditClassDialog({ schoolClass, classes, teachers, onSaved, onClose }) {
  const formId = useId();
  const [name, setName] = useState(schoolClass.name);
  const [teacherId, setTeacherId] = useState(String(schoolClass.class_teacher ?? ""));
  const [error, setError] = useState({});
  const [saving, setSaving] = useState(false);

  // "Janet Moraa, Grade 7" for someone who already has another class
  const teacherLabel = (teacher) => {
    const others = classes
      .filter((item) => item.class_teacher === teacher.id && item.id !== schoolClass.id)
      .map((item) => item.name);
    return [teacher.name, ...others].join(", ");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError({});
    try {
      const { data } = await api.patch(`/school-classes/${schoolClass.id}/`, {
        name,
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

  return (
    <Dialog
      title="Edit class"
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
      <form id={formId} className="dialog-fields" onSubmit={handleSubmit}>
        <div className="ui-label">
          <label htmlFor={`${formId}-name`}>Name</label>
          <input
            id={`${formId}-name`}
            className="ui-field"
            required
            maxLength={50}
            autoComplete="off"
            value={name}
            aria-invalid={Boolean(error.name)}
            aria-describedby={error.name ? `${formId}-name-error` : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setError({});
            }}
          />
          {error.name && (
            <p className="ui-error" id={`${formId}-name-error`} role="alert">
              {error.name}
            </p>
          )}
        </div>
        <div className="ui-label">
          <label htmlFor={`${formId}-teacher`}>Class teacher</label>
          <CustomDropdown
            id={`${formId}-teacher`}
            label="Class teacher"
            value={teacherId}
            onChange={setTeacherId}
            options={[
              { value: "", label: "No class teacher" },
              ...teachers.map((teacher) => ({
                value: String(teacher.id),
                label: teacherLabel(teacher),
              })),
            ]}
          />
        </div>
        {error.form && (
          <p className="ui-error" role="alert">
            {error.form}
          </p>
        )}
      </form>
    </Dialog>
  );
}

export default EditClassDialog;
