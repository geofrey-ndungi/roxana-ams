import { useState } from "react";
import { Check } from "lucide-react";
import api from "../../api/axios";
import Dialog from "../../components/Dialog";
import { plural } from "../../utils/format";
import { DAYS } from "./timetable";
import "./CopyTimetableSheet.css";

const dayName = (value) => DAYS.find((day) => day.value === value)?.label;

// Fills an empty term with the lessons of another one.
// sources: the terms with lessons, the newest first, from /lessons/copy/
// onCopied(lessons): the new lessons
function CopyTimetableSheet({ term, terms, sources, nameOf, onCopied, onClose }) {
  const startOf = (id) => terms.find((other) => other.id === id)?.start_date ?? "";
  const [sourceId, setSourceId] = useState(
    // The term just before this one is the most likely
    () => (sources.find(({ id }) => startOf(id) < term.start_date) ?? sources[0]).id,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const source = sources.find(({ id }) => id === sourceId);
  const title = `Import to ${nameOf(term.id)}`;

  const copy = async (event) => {
    event.preventDefault();
    if (busy || !source.lessons) return;
    setBusy(true);
    setError("");
    try {
      const response = await api.post("/lessons/copy/", { from: sourceId, to: term.id });
      onCopied(response.data);
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail ||
          "Nothing was imported. Check your connection and try again",
      );
      setBusy(false);
    }
  };

  return (
    <Dialog
      bare
      size="sheet"
      title={title}
      className="copy-sheet"
      canClose={!busy}
      onClose={onClose}
    >
      <form aria-busy={busy} onSubmit={copy}>
        <header className="sheet-head">
          <button type="button" className="ui-link" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <h2>{title}</h2>
          <button type="submit" className="ui-link" disabled={busy || !source.lessons}>
            {busy ? "Importing" : "Import"}
          </button>
        </header>

        <div className="copy-body">
          {error && (
            <p className="ui-error" role="alert">
              {error}
            </p>
          )}
          <div className="sheet-group" role="radiogroup" aria-label="Import from">
            {sources.map(({ id, lessons, classes }) => (
              <label key={id} className="copy-row">
                <input
                  type="radio"
                  name="copy-from"
                  value={id}
                  checked={id === sourceId}
                  disabled={busy}
                  onChange={() => {
                    setSourceId(id);
                    setError("");
                  }}
                />
                <span className="copy-name">{nameOf(id)}</span>
                <span className="ui-soft">
                  {lessons
                    ? `${plural(lessons, "lesson")} in ${plural(classes, "class", "classes")}`
                    : "Nothing to import"}
                </span>
                <Check className="copy-tick" size={19} strokeWidth={2.6} aria-hidden="true" />
              </label>
            ))}
          </div>

          {source.skipped.length > 0 && (
            <section className="copy-skipped" key={sourceId}>
              <h3>
                {plural(source.skipped.length, "lesson")} can’t be imported
              </h3>
              <ul className="sheet-group">
                {source.skipped.map((lesson) => (
                  <li key={lesson.id}>
                    {lesson.class_name}, {lesson.subject_name}
                    <span>
                      {dayName(lesson.day)} {lesson.period_name}. {lesson.reason}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </form>
    </Dialog>
  );
}

export default CopyTimetableSheet;
