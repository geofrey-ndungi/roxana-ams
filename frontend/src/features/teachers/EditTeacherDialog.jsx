import { useId, useState } from "react";
import api from "../../api/axios";
import Dialog from "../../components/Dialog";

const FIELDS = [
  { name: "first_name", label: "First name", required: true, maxLength: 150 },
  { name: "last_name", label: "Last name", required: true, maxLength: 150 },
  { name: "phone_number", label: "Phone", type: "tel", maxLength: 20 },
  { name: "email", label: "Email", type: "email", maxLength: 254 },
];

// Puts what the server refused under the right fields.
const readErrors = (requestError) => {
  const { status, data } = requestError.response || {};
  if (!status) {
    return { form: "Couldn’t reach the server. Check your connection and try again." };
  }
  const errors = {};
  FIELDS.forEach(({ name }) => {
    if (data?.[name]) errors[name] = [data[name]].flat()[0];
  });
  if (Object.keys(errors).length) return errors;
  return { form: "The changes were not saved. Please try again." };
};

function EditTeacherDialog({ teacher, onSaved, onClose }) {
  const formId = useId();
  const [values, setValues] = useState(() =>
    Object.fromEntries(FIELDS.map(({ name }) => [name, teacher[name] || ""])),
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const { data } = await api.patch(`/teachers/${teacher.id}/`, values);
      onSaved(data);
    } catch (requestError) {
      setErrors(readErrors(requestError));
      setSaving(false);
    }
  };

  return (
    <Dialog
      title="Edit teacher"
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
        {FIELDS.map(({ name, label, ...input }) => {
          const id = `${formId}-${name}`;
          return (
            <div key={name} className="ui-label">
              <label htmlFor={id}>{label}</label>
              <input
                {...input}
                id={id}
                className="ui-field"
                autoComplete="off"
                value={values[name]}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `${id}-error` : undefined}
                onChange={(event) => {
                  setValues({ ...values, [name]: event.target.value });
                  setErrors({ ...errors, [name]: undefined });
                }}
              />
              {errors[name] && (
                <p className="ui-error" id={`${id}-error`} role="alert">
                  {errors[name]}
                </p>
              )}
            </div>
          );
        })}
        {errors.form && (
          <p className="ui-error" role="alert">
            {errors.form}
          </p>
        )}
      </form>
    </Dialog>
  );
}

export default EditTeacherDialog;
