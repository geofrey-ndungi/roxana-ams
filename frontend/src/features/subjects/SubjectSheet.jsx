import { useEffect, useId, useRef, useState } from "react";
import api from "../../api/axios";
import AlertDialog from "../../components/AlertDialog";
import Dialog from "../../components/Dialog";
import { problemOf } from "./subject";
import "../announcements/AnnouncementSheet.css";

// Adds a subject, or changes the name and the classes of "subject"
function SubjectSheet({ subject = null, subjects, classes, onClose, onSaved }) {
  const formId = useId();
  const before = subject?.classes.map(({ id }) => id) ?? [];
  const [name, setName] = useState(subject?.name ?? "");
  const [picked, setPicked] = useState(before);
  const [discarding, setDiscarding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // The window opens on its first button, but a new subject starts with its name
  const nameRef = useRef(null);
  const isNew = !subject;
  useEffect(() => {
    if (isNew) nameRef.current.focus();
  }, [isNew]);

  const typed = name.trim();
  const isTwice = subjects.some(
    (one) => one.id !== subject?.id && one.name.toLowerCase() === typed.toLowerCase(),
  );
  const isChanged =
    typed !== (subject?.name ?? "") ||
    picked.length !== before.length ||
    picked.some((id) => !before.includes(id));
  const canSave = Boolean(typed) && picked.length > 0 && !isTwice && isChanged && !busy;
  const problem = isTwice ? "You already have this subject" : error;

  const toggle = ({ id, name: className }) => {
    if (!picked.includes(id)) {
      setPicked([...picked, id]);
      setError("");
    } else if (subject?.classes.find((one) => one.id === id)?.in_timetable) {
      setError(`${className} has lessons in the timetable`);
    } else {
      setPicked(picked.filter((one) => one !== id));
      setError("");
    }
  };

  const save = async (event) => {
    event.preventDefault();
    if (!canSave) return;
    setBusy(true);
    setError("");
    const body = { name: typed, classes: picked };
    try {
      const { data } = subject
        ? await api.patch(`/subjects/${subject.id}/`, body)
        : await api.post("/subjects/", body);
      onSaved(data);
    } catch (requestError) {
      setError(problemOf(requestError));
      setBusy(false);
    }
  };

  const close = () => (isChanged ? setDiscarding(true) : onClose());
  const heading = subject ? "Edit subject" : "New subject";
  const word = subject ? "Save" : "Add";

  return (
    <>
      <Dialog
        bare
        size="sheet"
        className="an-sheet"
        title={heading}
        canClose={!busy}
        closeOnBackdrop={false}
        onClose={close}
      >
        <form noValidate aria-busy={busy} onSubmit={save}>
          <header className="sheet-head">
            <button type="button" className="ui-link" disabled={busy} onClick={close}>
              Cancel
            </button>
            <h2>{heading}</h2>
            <button type="submit" className="ui-link" disabled={!canSave}>
              {busy ? (subject ? "Saving" : "Adding") : word}
            </button>
          </header>
          <div className="an-body">
            <div className="sheet-group">
              <div className="sheet-row">
                <label htmlFor={`${formId}-name`}>Name</label>
                <input
                  ref={nameRef}
                  id={`${formId}-name`}
                  type="text"
                  maxLength={40}
                  autoComplete="off"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setError("");
                  }}
                />
              </div>
              <p className="sj-label" id={`${formId}-classes`}>
                Classes
              </p>
              <div className="an-chips" role="group" aria-labelledby={`${formId}-classes`}>
                {classes.map((one) => (
                  <button
                    key={one.id}
                    type="button"
                    aria-pressed={picked.includes(one.id)}
                    onClick={() => toggle(one)}
                  >
                    {one.name}
                  </button>
                ))}
              </div>
            </div>
            {problem && (
              <p className="ui-error" role="alert">
                {problem}
              </p>
            )}
          </div>
        </form>
      </Dialog>
      {discarding && (
        <AlertDialog
          title={subject ? "Discard changes?" : "Discard this subject?"}
          left={{ label: "Keep editing", onClick: () => setDiscarding(false) }}
          right={{ label: "Discard", onClick: onClose, isDanger: true }}
          onClose={() => setDiscarding(false)}
        />
      )}
    </>
  );
}

export default SubjectSheet;
