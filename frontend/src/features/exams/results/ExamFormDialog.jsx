import { useId } from "react";
import CustomDropdown from "../../../components/CustomDropdown";
import Dialog from "../../../components/Dialog";

// "TERM_1" and "2026-01-05" become "TERM 1, 2026"
const termLabel = (term) =>
  `${term.name.replace("_", " ")}, ${term.start_date.slice(0, 4)}`;

// Creates a new examination, or edits an existing one.
function ExamFormDialog({
  isEditing,
  form,
  terms,
  classes,
  error,
  busy,
  onChange,
  onSubmit,
  onClose,
}) {
  const formId = useId();
  const termId = useId();
  const toggleClass = (id, checked) =>
    onChange({
      classIds: checked
        ? [...form.classIds, id]
        : form.classIds.filter((classId) => classId !== id),
    });
  let submitLabel = isEditing ? "Save changes" : "Create examination";
  if (busy) submitLabel = isEditing ? "Saving…" : "Creating…";

  return (
    <Dialog
      title={isEditing ? "Edit examination" : "New examination"}
      canClose={!busy}
      closeOnBackdrop={false}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ui-button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            className="ui-button is-primary"
            disabled={busy}
          >
            {submitLabel}
          </button>
        </>
      }
    >
      <form id={formId} className="dialog-fields" onSubmit={onSubmit}>
        <label className="ui-label">
          Name
          <input
            className="ui-field"
            autoFocus
            required
            maxLength={100}
            value={form.title}
            onChange={(event) => onChange({ title: event.target.value })}
            placeholder="Mid-term"
          />
        </label>
        <div className="ui-label">
          <label htmlFor={termId}>Term</label>
          <CustomDropdown
            id={termId}
            label="Term"
            placeholder="Choose a term"
            value={form.termId}
            invalid={!form.termId && error === "Select a term."}
            onChange={(value) => onChange({ termId: value })}
            options={terms.map((term) => ({
              value: String(term.id),
              label: termLabel(term),
            }))}
          />
        </div>
        <fieldset className="ex-class-picker" disabled={busy}>
          <legend>Classes</legend>
          {classes.map((schoolClass) => {
            const classId = String(schoolClass.id);
            return (
              <label className="ui-check" key={schoolClass.id}>
                <input
                  type="checkbox"
                  checked={form.classIds.includes(classId)}
                  onChange={(event) => toggleClass(classId, event.target.checked)}
                />
                {schoolClass.name}
              </label>
            );
          })}
          {classes.length === 0 && (
            <p className="ui-soft">There are no classes from Grade 4 to 9.</p>
          )}
        </fieldset>
        {error && (
          <p className="ui-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

export default ExamFormDialog;
