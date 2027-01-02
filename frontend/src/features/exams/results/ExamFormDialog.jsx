import { useEffect, useId, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import Busy from "../../../components/Busy";
import AlertDialog from "../../../components/AlertDialog";
import CustomDropdown from "../../../components/CustomDropdown";
import Dialog from "../../../components/Dialog";
import { byName } from "../../announcements/announcement";
import { upcomingOf } from "../../../utils/years";
import { shortTitle } from "./examHelpers";
import "./ExamFormDialog.css";

// "TERM_1" and "2026-01-05" become "Term 1 2026"
const termLabel = (term) =>
  `Term ${term.name.replace(/\D/g, "")} ${term.start_date.slice(0, 4)}`;

// Adds an examination, or changes the name, term and classes of "group".
// groups: every examination, to see a name that is used twice
// error: what the server said. onSubmit gets { title, term, school_classes }.
function ExamFormDialog({
  group = null,
  groups,
  terms,
  classes,
  error,
  busy,
  onChange,
  onSubmit,
  onClose,
}) {
  const { t } = useTranslation();
  const formId = useId();
  const nameRef = useRef(null);
  const classesRef = useRef(null);
  const before = {
    title: group?.title ?? "",
    term: group ? String(group.exams[0].term) : "",
    classIds: group?.exams.map((exam) => exam.school_class) ?? [],
  };
  const [title, setTitle] = useState(before.title);
  const [chosenTerm, setChosenTerm] = useState(before.term);
  const [picked, setPicked] = useState(before.classIds);
  const [hasTried, setHasTried] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  // The window opens on its first button, but a new examination starts with its name
  const isNew = !group;
  useEffect(() => {
    if (isNew) nameRef.current.focus();
  }, [isNew]);

  // This is the one, until another is chosen
  const termId = chosenTerm || String(upcomingOf(terms)?.id ?? "");
  const term = terms.find(({ id }) => String(id) === termId);
  const sortedTerms = [...terms].sort((a, b) => b.start_date.localeCompare(a.start_date));
  const sortedClasses = [...classes].sort(byName);

  const name = title.trim();
  const isTwice =
    Boolean(name) &&
    groups.some(
      (one) =>
        one.key !== group?.key &&
        String(one.exams[0].term) === termId &&
        [one.title, shortTitle(one)].some(
          (used) => used.toLowerCase() === name.toLowerCase(),
        ),
    );
  const isNameMissing = hasTried && !name;
  const isClassMissing = hasTried && picked.length === 0;
  const hasAll = classes.length > 0 && picked.length === classes.length;
  const isChanged =
    name !== before.title ||
    (chosenTerm !== before.term && chosenTerm !== "") ||
    picked.length !== before.classIds.length ||
    picked.some((id) => !before.classIds.includes(id));

  // Any change takes the last error away
  const change = (set) => (value) => {
    set(value);
    onChange();
  };
  const pick = change(setPicked);

  const submit = (event) => {
    event.preventDefault();
    if (busy || (group && !isChanged)) return;
    if (!name || isTwice || !termId || picked.length === 0) {
      setHasTried(true);
      if (!name || isTwice) nameRef.current.focus();
      else if (termId) classesRef.current.querySelector("input")?.focus();
      return;
    }
    onSubmit({ title: name, term: Number(termId), school_classes: picked });
  };

  const close = () => (isChanged ? setDiscarding(true) : onClose());
  const heading = group ? t("results.edit") : t("results.new");

  return (
    <>
      <Dialog
        bare
        size="sheet"
        className="exam-sheet"
        title={heading}
        canClose={!busy}
        closeOnBackdrop={false}
        onClose={close}
      >
        <form noValidate aria-busy={busy} onSubmit={submit}>
          <header className="sheet-head">
            <button type="button" className="ui-link" disabled={busy} onClick={close}>
              {t("common.cancel")}
            </button>
            <h2>{heading}</h2>
            <button
              type="submit"
              className="ui-link"
              disabled={busy || (Boolean(group) && !isChanged)}
            >
              <Busy on={busy} text={t(group ? "common.savingShort" : "common.creating")}>
                {t(group ? "common.save" : "common.create")}
              </Busy>
            </button>
          </header>

          <div className="exam-sheet-body">
            {error && (
              <p className="ui-error exam-sheet-error" role="alert">
                {error}
              </p>
            )}
            <div className="sheet-group">
              <div className={`sheet-row ${isNameMissing || isTwice ? "is-bad" : ""}`}>
                <label htmlFor={`${formId}-name`}>{t("common.name")}</label>
                <input
                  ref={nameRef}
                  id={`${formId}-name`}
                  type="text"
                  aria-required
                  aria-invalid={isNameMissing || isTwice}
                  aria-describedby={isTwice ? `${formId}-twice` : undefined}
                  maxLength={100}
                  autoComplete="off"
                  placeholder={t("password.required")}
                  value={title}
                  onChange={(event) => change(setTitle)(event.target.value)}
                />
              </div>
              {isTwice && (
                <p className="ui-error exam-sheet-twice" id={`${formId}-twice`} role="alert">
                  {t("results.alreadyHas", {
                    term: term ? termLabel(term) : t("results.thatTerm"),
                    name,
                  })}
                </p>
              )}
              <div className={`sheet-row ${hasTried && !termId ? "is-bad" : ""}`}>
                <label htmlFor={`${formId}-term`}>{t("attendance.term")}</label>
                <CustomDropdown
                  id={`${formId}-term`}
                  label={t("attendance.term")}
                  placeholder={t("password.required")}
                  value={termId}
                  invalid={hasTried && !termId}
                  onChange={change(setChosenTerm)}
                  options={sortedTerms.map((one) => ({
                    value: String(one.id),
                    label: termLabel(one),
                  }))}
                />
              </div>
            </div>

            <div className="exam-sheet-head">
              <h3 id={`${formId}-classes`}>{t("nav.classes")}</h3>
              {classes.length > 0 && (
                <button
                  type="button"
                  className="ui-link"
                  disabled={busy}
                  onClick={() => pick(hasAll ? [] : sortedClasses.map(({ id }) => id))}
                >
                  {hasAll ? t("common.clear") : t("common.selectAll")}
                </button>
              )}
            </div>
            <div
              ref={classesRef}
              className="sheet-group"
              role="group"
              aria-labelledby={`${formId}-classes`}
              aria-describedby={isClassMissing ? `${formId}-none` : undefined}
            >
              {sortedClasses.map(({ id, name: className }) => (
                <label key={id} className="exam-sheet-class">
                  {className}
                  <input
                    type="checkbox"
                    checked={picked.includes(id)}
                    disabled={busy}
                    onChange={(event) =>
                      pick(
                        event.target.checked
                          ? [...picked, id]
                          : picked.filter((one) => one !== id),
                      )
                    }
                  />
                  <span className="exam-sheet-tick" aria-hidden="true">
                    <Check size={15} strokeWidth={2.75} />
                  </span>
                </label>
              ))}
              {classes.length === 0 && <p className="exam-sheet-empty">{t("results.noGrades")}</p>}
            </div>
            {isClassMissing && (
              <p className="ui-error exam-sheet-error is-below" id={`${formId}-none`} role="alert">
                {t("results.chooseClass")}
              </p>
            )}
          </div>
        </form>
      </Dialog>

      {discarding && (
        <AlertDialog
          title={group ? t("announcements.askDiscardChanges") : t("results.askDiscardExam")}
          left={{ label: t("announcements.keepEditing"), onClick: () => setDiscarding(false) }}
          right={{ label: t("announcements.discard"), onClick: onClose, isDanger: true }}
          onClose={() => setDiscarding(false)}
        />
      )}
    </>
  );
}

export default ExamFormDialog;
