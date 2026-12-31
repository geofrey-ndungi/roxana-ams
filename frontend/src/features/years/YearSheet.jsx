import { useId, useState } from "react";
import api from "../../api/axios";
import AlertDialog from "../../components/AlertDialog";
import DatePicker from "../../components/DatePicker";
import Dialog from "../../components/Dialog";
import { plural } from "../../utils/format";
import TermStrip from "./TermStrip";
import {
  ROW_NAMES,
  countLeftOut,
  draftForEdit,
  draftForNew,
  findProblems,
  sayDate,
} from "./yearDates";

const sayFull = (iso) => sayDate(iso, { weekday: "short", year: "numeric" }).replace(",", "");

// Adds a year, or changes one. year: the one to change, or null for a new one.
// onDone(message): it was saved or deleted
function YearSheet({ year, years, today, onDone, onClose }) {
  const [before] = useState(() => (year ? draftForEdit(year, years) : draftForNew(years)));
  const [draft, setDraft] = useState(before);
  const [hasOwnDates, setHasOwnDates] = useState(false);
  const [asking, setAsking] = useState(null); // "discard", "dates", "delete" or null
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const yearId = useId();
  const noteId = useId();

  const others = years.filter((other) => other.id !== year?.id);
  const problems = findProblems(draft, others);
  const isSame = JSON.stringify(draft) === JSON.stringify(before);
  // Dates that were only suggested can be saved without changing them
  const isSaved = isSame && Boolean(year?.terms.length);
  const isWrong = Boolean(problems.name) || problems.rows.some(Boolean);
  const leftOut = year ? countLeftOut(year, draft.rows) : 0;
  const title = year ? `Edit ${year.year}` : "New year";

  const change = (next) => {
    setDraft(next);
    setError("");
  };

  const changeName = (value) => {
    const name = value.replace(/\D/g, "").slice(0, 4);
    // Suggested dates follow the year, until someone changes one of them
    if (!year && !hasOwnDates && /^20\d\d$/.test(name)) {
      change(draftForNew(years, Number(name)));
    } else change({ ...draft, year: name });
  };

  const changeDate = (row, side, iso) => {
    setHasOwnDates(true);
    change({
      ...draft,
      rows: draft.rows.map((dates, index) =>
        index === row ? dates.map((old, position) => (position === side ? iso : old)) : dates,
      ),
    });
  };

  const send = async (request, message) => {
    setBusy(true);
    setError("");
    try {
      await request();
      onDone(message);
    } catch (requestError) {
      const { status, data } = requestError.response || {};
      setError(
        status === 400 && data?.detail
          ? data.detail
          : "Nothing was saved. Check your connection and try again",
      );
      setBusy(false);
      setAsking(null);
    }
  };

  const save = () => {
    const [[start_date, end_date], ...terms] = draft.rows;
    const body = {
      year: Number(draft.year),
      start_date,
      end_date,
      terms: terms.map(([start, end]) => ({ start_date: start, end_date: end })),
    };
    return send(
      () =>
        year
          ? api.put(`/academic-years/${year.id}/`, body)
          : api.post("/academic-years/", body),
      `${draft.year} saved`,
    );
  };

  const leave = () => {
    if (busy) return;
    if (isSame) onClose();
    else setAsking("discard");
  };

  const cancel = { label: "Cancel", onClick: () => setAsking(null) };
  const questions = {
    discard: {
      title: "Discard changes?",
      left: { label: "Keep editing", onClick: () => setAsking(null) },
      right: { label: "Discard", onClick: onClose, isDanger: true },
    },
    dates: {
      title: "Save these dates?",
      text: `${plural(leftOut, "day")} with attendance will be outside the terms. Nothing is deleted.`,
      left: cancel,
      right: { label: busy ? "Saving" : "Save", onClick: save },
    },
    delete: {
      title: `Delete ${year?.year}?`,
      text: "You can’t undo this.",
      left: cancel,
      right: {
        label: busy ? "Deleting" : "Delete",
        isDanger: true,
        onClick: () =>
          send(() => api.delete(`/academic-years/${year.id}/`), `${year.year} deleted`),
      },
    },
  };

  return (
    <>
      <Dialog
        bare
        size="sheet"
        title={title}
        className="ay-sheet"
        canClose={!busy}
        closeOnBackdrop={false}
        onClose={leave}
      >
        <form
          noValidate
          aria-busy={busy}
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || isWrong || isSaved) return;
            if (leftOut) setAsking("dates");
            else save();
          }}
        >
          <header className="sheet-head">
            <button type="button" className="ui-link" disabled={busy} onClick={leave}>
              Cancel
            </button>
            <h2>{title}</h2>
            <button type="submit" className="ui-link" disabled={busy || isWrong || isSaved}>
              {busy ? "Saving" : "Save"}
            </button>
          </header>

          <div className="ay-body">
            {error && (
              <p className="ui-error" role="alert">
                {error}
              </p>
            )}
            <div className="sheet-group">
              <div className="ay-line">
                <div className="ay-pair">
                  <label htmlFor={yearId}>Year</label>
                  <input
                    id={yearId}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Required"
                    readOnly={busy}
                    aria-invalid={Boolean(problems.name)}
                    aria-describedby={noteId}
                    value={draft.year}
                    onChange={(event) => changeName(event.target.value)}
                  />
                </div>
                <p className="ay-no" id={noteId} role="status">
                  {problems.name}
                </p>
              </div>

              {draft.rows.map((dates, row) => (
                <div key={ROW_NAMES[row]} className="ay-line" role="group" aria-label={ROW_NAMES[row]}>
                  <div className="ay-pair">
                    <span>{ROW_NAMES[row]}</span>
                    {dates.map((iso, side) => (
                      <DatePicker
                        key={side}
                        align="start"
                        value={iso}
                        today={dates[0] || draft.rows[0][0] || today}
                        label={`${side ? "Ends" : "Starts"} ${iso ? sayFull(iso) : ""}`.trim()}
                        onChange={(next) => changeDate(row, side, next)}
                      >
                        {iso ? (
                          <span>
                            <span className="ay-day">{sayDate(iso, { weekday: "short" }).slice(0, 3)} </span>
                            {sayDate(iso, { year: "numeric" })}
                          </span>
                        ) : (
                          <span className="ui-soft">Add date</span>
                        )}
                      </DatePicker>
                    ))}
                  </div>
                  <p className="ay-no" role="status">
                    {problems.rows[row]}
                  </p>
                </div>
              ))}
            </div>

            <TermStrip
              isSmall
              year={draft.rows[0]}
              terms={draft.rows.slice(1)}
              today={today}
              isBad={(index) => Boolean(problems.rows[index + 1])}
            />
            {draft.note && <p className="ay-note">{draft.note}</p>}

            {year?.can_delete && (
              <button
                type="button"
                className="sheet-delete"
                disabled={busy}
                onClick={() => setAsking("delete")}
              >
                Delete year
              </button>
            )}
          </div>
        </form>
      </Dialog>

      {asking && (
        <AlertDialog {...questions[asking]} busy={busy} onClose={() => setAsking(null)} />
      )}
    </>
  );
}

export default YearSheet;
