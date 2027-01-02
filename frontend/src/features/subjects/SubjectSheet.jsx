import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import AlertDialog from "../../components/AlertDialog";
import Dialog from "../../components/Dialog";
import { problemOf } from "./subject";
import "../announcements/AnnouncementSheet.css";

// Adds a subject, or changes the name and the classes of "subject"
function SubjectSheet({ subject = null, subjects, classes, onClose, onSaved }) {
  const { t } = useTranslation();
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
  const problem = isTwice ? t("subjects.haveAlready") : error;

  const toggle = ({ id, name: className }) => {
    if (!picked.includes(id)) {
      setPicked([...picked, id]);
      setError("");
    } else if (subject?.classes.find((one) => one.id === id)?.in_timetable) {
      setError(t("subjects.hasLessons", { class: className }));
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
  const heading = subject ? t("subjects.edit") : t("subjects.new");
  const word = subject ? t("common.save") : t("profile.add");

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
              {t("common.cancel")}
            </button>
            <h2>{heading}</h2>
            <button type="submit" className="ui-link" disabled={!canSave}>
              <Busy on={busy} text={t(subject ? "common.savingShort" : "common.addingShort")}>
                {word}
              </Busy>
            </button>
          </header>
          <div className="an-body">
            <div className="sheet-group">
              <div className="sheet-row">
                <label htmlFor={`${formId}-name`}>{t("common.name")}</label>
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
                {t("nav.classes")}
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
          title={subject ? t("announcements.askDiscardChanges") : t("subjects.askDiscard")}
          left={{ label: t("announcements.keepEditing"), onClick: () => setDiscarding(false) }}
          right={{ label: t("announcements.discard"), onClick: onClose, isDanger: true }}
          onClose={() => setDiscarding(false)}
        />
      )}
    </>
  );
}

export default SubjectSheet;
