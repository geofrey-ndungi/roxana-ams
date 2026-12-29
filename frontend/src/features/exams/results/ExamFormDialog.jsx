import { X } from "lucide-react";
import ExamDropdown from "./ExamDropdown";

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
  const toggleClass = (id, checked) =>
    onChange({
      classIds: checked
        ? [...form.classIds, id]
        : form.classIds.filter((classId) => classId !== id),
    });

  return (
    <div
      className="ex-dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <section
        className="ex-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ex-dialog-title"
      >
        <header className="ex-dialog-header">
          <div>
            <h2 id="ex-dialog-title">
              {isEditing ? "Edit examination" : "New examination"}
            </h2>
            <p>
              {isEditing
                ? "Update the exam details and classes sitting it."
                : "Choose the exam name, term, and one or more classes."}
            </p>
          </div>
          <button
            type="button"
            className="ex-dialog-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </header>
        <form className="ex-dialog-form" onSubmit={onSubmit}>
          <label>
            Examination name
            <input
              autoFocus
              required
              maxLength={100}
              value={form.title}
              onChange={(event) => onChange({ title: event.target.value })}
              placeholder="e.g. Term 2 Assessment"
            />
          </label>
          <div className="ex-dialog-fields">
            <label>
              Term
              <ExamDropdown
                className="ex-select-control"
                label="Term"
                placeholder="Select term"
                required
                invalid={!form.termId && error === "Select a term."}
                value={form.termId}
                options={terms.map((term) => ({
                  value: String(term.id),
                  label: `${term.name.replace("_", " ")} · ${term.start_date.slice(0, 4)}`,
                }))}
                onChange={(value) => onChange({ termId: value })}
              />
            </label>
            <fieldset className="ex-class-picker" disabled={busy}>
              <legend>Classes · {form.classIds.length} selected</legend>
              <div className="ex-class-options">
                {classes.map((schoolClass) => {
                  const classValue = String(schoolClass.id);
                  return (
                    <label className="ex-class-option" key={schoolClass.id}>
                      <input
                        type="checkbox"
                        value={classValue}
                        checked={form.classIds.includes(classValue)}
                        onChange={(event) =>
                          toggleClass(classValue, event.target.checked)
                        }
                      />
                      <span>{schoolClass.name}</span>
                    </label>
                  );
                })}
                {classes.length === 0 && (
                  <p className="ex-class-empty">No eligible classes found.</p>
                )}
              </div>
            </fieldset>
          </div>
          <p className="ex-dialog-hint">
            {isEditing
              ? "Uncheck a class to remove it. Removed classes lose their exam marks and results."
              : "Subjects and teachers will be added from the class timetable."}
          </p>
          {error && <p className="ex-dialog-error" role="alert">{error}</p>}
          <footer className="ex-dialog-actions">
            <button
              type="button"
              className="ex-button ex-cancel-button"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="ex-button ex-create-button"
              disabled={busy}
            >
              {busy
                ? isEditing
                  ? "Saving…"
                  : "Creating…"
                : isEditing
                  ? "Save changes"
                  : "Create examination"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default ExamFormDialog;
