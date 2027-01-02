import { useEffect, useId, useRef, useState } from "react";
import { Check } from "lucide-react";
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
  const heading = group ? "Edit examination" : "New examination";
  let word = group ? "Save" : "Create";
  if (busy) word = group ? "Saving" : "Creating";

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
              Cancel
            </button>
            <h2>{heading}</h2>
            <button
              type="submit"
              className="ui-link"
              disabled={busy || (Boolean(group) && !isChanged)}
            >
              {word}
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
                <label htmlFor={`${formId}-name`}>Name</label>
                <input
                  ref={nameRef}
                  id={`${formId}-name`}
                  type="text"
                  aria-required
                  aria-invalid={isNameMissing || isTwice}
                  aria-describedby={isTwice ? `${formId}-twice` : undefined}
                  maxLength={100}
                  autoComplete="off"
                  placeholder="Required"
                  value={title}
                  onChange={(event) => change(setTitle)(event.target.value)}
                />
              </div>
              {isTwice && (
                <p className="ui-error exam-sheet-twice" id={`${formId}-twice`} role="alert">
                  {term ? termLabel(term) : "That term"} already has {name}
                </p>
              )}
              <div className={`sheet-row ${hasTried && !termId ? "is-bad" : ""}`}>
                <label htmlFor={`${formId}-term`}>Term</label>
                <CustomDropdown
                  id={`${formId}-term`}
                  label="Term"
                  placeholder="Required"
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
              <h3 id={`${formId}-classes`}>Classes</h3>
              {classes.length > 0 && (
                <button
                  type="button"
                  className="ui-link"
                  disabled={busy}
                  onClick={() => pick(hasAll ? [] : sortedClasses.map(({ id }) => id))}
                >
                  {hasAll ? "Clear" : "Select all"}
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
              {classes.length === 0 && (
                <p className="exam-sheet-empty">There are no classes from Grade 4 to 9</p>
              )}
            </div>
            {isClassMissing && (
              <p className="ui-error exam-sheet-error is-below" id={`${formId}-none`} role="alert">
                Choose at least one class
              </p>
            )}
          </div>
        </form>
      </Dialog>

      {discarding && (
        <AlertDialog
          title={group ? "Discard changes?" : "Discard this examination?"}
          left={{ label: "Keep editing", onClick: () => setDiscarding(false) }}
          right={{ label: "Discard", onClick: onClose, isDanger: true }}
          onClose={() => setDiscarding(false)}
        />
      )}
    </>
  );
}

export default ExamFormDialog;
