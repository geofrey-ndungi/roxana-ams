import { useState } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import Dialog from "../../components/Dialog";
import { fromServer } from "../../i18n/server";
import "./CopyTimetableSheet.css";

// Fills an empty term with the lessons of another one.
// sources: the terms with lessons, the newest first, from /lessons/copy/
// onCopied(lessons): the new lessons
function CopyTimetableSheet({ term, terms, sources, nameOf, onCopied, onClose }) {
  const { t } = useTranslation();
  const startOf = (id) => terms.find((other) => other.id === id)?.start_date ?? "";
  const [sourceId, setSourceId] = useState(
    // The term just before this one is the most likely
    () => (sources.find(({ id }) => startOf(id) < term.start_date) ?? sources[0]).id,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const source = sources.find(({ id }) => id === sourceId);
  const title = t("timetable.importTo", { term: nameOf(term.id) });

  const copy = async (event) => {
    event.preventDefault();
    if (busy || !source.lessons) return;
    setBusy(true);
    setError("");
    try {
      const response = await api.post("/lessons/copy/", { from: sourceId, to: term.id });
      onCopied(response.data);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || t("timetable.nothingImported"));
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
            {t("common.cancel")}
          </button>
          <h2>{title}</h2>
          <button type="submit" className="ui-link" disabled={busy || !source.lessons}>
            <Busy on={busy} text={t("timetable.importing")}>
              {t("timetable.import")}
            </Busy>
          </button>
        </header>

        <div className="copy-body">
          {error && (
            <p className="ui-error" role="alert">
              {error}
            </p>
          )}
          <div className="sheet-group" role="radiogroup" aria-label={t("timetable.importFrom")}>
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
                    ? t("timetable.lessonsIn", {
                        count: lessons,
                        classes: t("timetable.classesIn", { count: classes }),
                      })
                    : t("timetable.nothingToImport")}
                </span>
                <Check className="copy-tick" size={19} strokeWidth={2.6} aria-hidden="true" />
              </label>
            ))}
          </div>

          {source.skipped.length > 0 && (
            <section className="copy-skipped" key={sourceId}>
              <h3>{t("timetable.cantImport", { count: source.skipped.length })}</h3>
              <ul className="sheet-group">
                {source.skipped.map((lesson) => (
                  <li key={lesson.id}>
                    {lesson.class_name}, {lesson.subject_name}
                    <span>
                      {t(`dates.days.${lesson.day}`)} {lesson.period_name}.{" "}
                      {fromServer(lesson.reason)}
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
