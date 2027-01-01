import { Check, ChevronLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../../api/axios";
import AlertDialog from "../../../components/AlertDialog";
import Avatar from "../../../components/Avatar";
import LoadProblem from "../../../components/LoadProblem";
import Segments from "../../../components/Segments";
import Toast from "../../../components/Toast";
import { STATUSES, countStatuses } from "../../dashboard/attendance";
import { formatDate } from "../../../utils/format";
import DayPicker from "./DayPicker";
import Problem from "./Problem";
import { markedOf } from "./counts";
import useDay from "./useDay";

const OPTIONS = Object.entries(STATUSES).map(([value, { label }]) => ({ value, label }));
const NO_CHANGES = {};

// "08:12" on the day itself, "19 Oct at 08:12" when it was marked later
const formatMarked = (iso, day) => {
  const inKenya = { timeZone: "Africa/Nairobi" };
  const at = new Date(iso);
  const time = at.toLocaleTimeString("en-GB", {
    ...inKenya,
    hour: "2-digit",
    minute: "2-digit",
  });
  const date = at.toLocaleDateString("en-CA", inKenya);
  return date === day ? `at ${time}` : `on ${formatDate(date, "short")} at ${time}`;
};

const joinNames = (names) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];

// Asks before the page is left with changes that aren't saved. Returns the question
// to show, or null, and a function for everything here that leaves.
function useLeaveQuestion(hasChanges) {
  const navigate = useNavigate();
  const [next, setNext] = useState(null);

  useEffect(() => {
    if (!hasChanges) return undefined;
    const warn = (event) => event.preventDefault();
    // Links elsewhere, such as the sidebar
    const catchLink = (event) => {
      const link = event.target.closest?.("a[href]");
      const isNewTab = event.ctrlKey || event.metaKey || event.shiftKey || link?.target;
      if (!link || isNewTab || link.origin !== window.location.origin) return;
      event.preventDefault();
      event.stopPropagation();
      setNext(() => () => navigate(link.pathname + link.search));
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", catchLink, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", catchLink, true);
    };
  }, [hasChanges, navigate]);

  const question = next && (
    <AlertDialog
      title="Leave without saving?"
      left={{ label: "Stay", onClick: () => setNext(null) }}
      right={{
        label: "Leave",
        isDanger: true,
        onClick: () => {
          setNext(null);
          next();
        },
      }}
      onClose={() => setNext(null)}
    />
  );
  return [question, (go) => (hasChanges ? setNext(() => go) : go())];
}

// name: known already when it was opened from the list
function ClassDay({ classId, name, day, last, slide, onDay, onBack }) {
  const { data, problem, isLoading, change, loadAgain } = useDay(
    `/admin/attendance/classes/${classId}/`,
    day,
  );
  // { day, marks: { enrollment: status } }, only what is different from what is saved
  const [draft, setDraft] = useState({ day, marks: NO_CHANGES });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null); // { text, id }
  const [isFilling, setIsFilling] = useState(false);
  const titleRef = useRef(null);

  const marks = draft.day === day ? draft.marks : NO_CHANGES;
  const hasChanges = Object.keys(marks).length > 0;
  const [question, leave] = useLeaveQuestion(hasChanges);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true, focusVisible: false });
  }, []);

  if (problem === "missing") {
    return (
      <LoadProblem
        problem="missing"
        name="class"
        list="classes"
        listPath="/attendance"
      />
    );
  }

  const students = (data?.students || []).map((student) => ({
    ...student,
    saved: student.status,
    status: marks[student.enrollment] || student.status,
  }));
  const counts = countStatuses(students);
  const marked = markedOf(counts);
  const isPartly = marked < students.length;

  const mark = ({ enrollment, saved }, status) => {
    setIsFilling(false);
    const next = { ...marks, [enrollment]: status };
    if (status === saved) delete next[enrollment];
    setDraft({ day, marks: next });
  };

  const markTheRest = () => {
    setIsFilling(true);
    setDraft({
      day,
      marks: Object.fromEntries(
        students
          .filter(({ status, saved }) => status !== saved || !status)
          .map(({ enrollment, status }) => [enrollment, status || "PRESENT"]),
      ),
    });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      // Only what changed, so what the teacher marks at the same time stays
      const { data: saved } = await api.post("/attendance/bulk/", {
        date: day,
        records: Object.entries(marks).map(([enrollment, status]) => ({
          enrollment: Number(enrollment),
          status,
        })),
      });
      change((current) => ({
        ...current,
        marked_by: [
          ...current.marked_by.filter(({ name: who }) => who !== "you"),
          { name: "you", at: saved.saved_at },
        ],
        students: current.students.map((student) => ({
          ...student,
          status: marks[student.enrollment] || student.status,
        })),
      }));
      setDraft({ day, marks: NO_CHANGES });
    } catch (problemSaving) {
      console.error(problemSaving);
      setError({
        text: problemSaving.response?.data?.detail || "The attendance wasn’t saved",
        id: Date.now(),
      });
    } finally {
      setSaving(false);
    }
  };

  const isSaved = students.length > 0 && !isPartly && !hasChanges && !isLoading;
  let by = "";
  if (data?.marked_by.length) {
    const people = data.marked_by.map(({ name: who, at }) =>
      at ? `${who} ${formatMarked(at, data.date)}` : who,
    );
    by = `Marked by ${joinNames(people)}`;
  } else if (data && !data.students.some(({ status }) => status)) by = "Not marked yet";

  let saveText = "Save";
  if (saving) saveText = "Saving…";
  else if (isSaved) saveText = "Saved";

  let body;
  if (problem) body = <Problem onRetry={loadAgain} />;
  else if (!data) {
    body = (
      <div className="aa-bones" role="status" aria-label="Loading the class">
        {[70, 84, 62, 78, 66, 80].map((width) => (
          <span
            key={width}
            className="ui-bone"
            style={{ width: `${width}%`, height: 12, marginBottom: 34 }}
          />
        ))}
      </div>
    );
  } else if (students.length === 0) {
    body = <p className="ui-soft aa-empty is-alone">No students in this class</p>;
  } else {
    body = (
      <>
        <div className={`aa-counts ${isLoading ? "is-loading" : ""}`}>
          {isPartly && (
            <b>
              {marked} of {students.length} marked
            </b>
          )}
          {OPTIONS.map(({ value, label }) => (
            <span key={value} className={`is-${value.toLowerCase()}`}>
              <b>{counts[value]}</b> {label.toLowerCase()}
            </span>
          ))}
          {/* Keeps its place until saving, so the list under it doesn't jump */}
          {students.some(({ saved }) => !saved) && (
            <button
              type="button"
              className="ui-link"
              style={isPartly ? undefined : { visibility: "hidden" }}
              disabled={isLoading || saving}
              onClick={markTheRest}
            >
              Mark the rest present
            </button>
          )}
        </div>
        <div
          className={`aa-scroll ${isLoading ? "is-loading" : ""}`}
          aria-busy={isLoading}
        >
          <ul
            key={data.date}
            className={`aa-roll aa-swap ${slide} ${isFilling ? "is-filling" : ""}`}
            inert={isLoading || saving}
          >
            {students.map((student, index) => (
              <li key={student.enrollment} style={{ "--index": Math.min(index, 24) }}>
                <Avatar name={student.name} photo={student.photo} />
                <div>
                  <span>{student.name}</span>
                  <Segments
                    label={student.name}
                    options={OPTIONS}
                    value={student.status}
                    onChange={(status) => mark(student, status)}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </>
    );
  }

  return (
    <>
      <header className="aa-head">
        <div>
          <button type="button" className="ui-link aa-back" onClick={() => leave(onBack)}>
            <ChevronLeft size={18} aria-hidden="true" />
            Attendance
          </button>
          <h1 ref={titleRef} tabIndex={-1}>
            {data?.name || name || "\u00a0"}
          </h1>
          <p className="ui-soft">{by || "\u00a0"}</p>
        </div>
        <div>
          <DayPicker day={day} last={last} onChange={(next) => leave(() => onDay(next))} />
          <button
            type="button"
            className={`ui-button is-small is-primary aa-save ${isSaved ? "is-saved" : ""}`}
            disabled={!hasChanges || saving || isLoading}
            aria-busy={saving}
            onClick={save}
          >
            {isSaved && <Check size={16} strokeWidth={2.4} aria-hidden="true" />}
            {saveText}
          </button>
        </div>
      </header>
      {body}
      {question}
      {error && (
        <Toast key={error.id} isLong onDone={() => setError(null)}>
          {error.text}
        </Toast>
      )}
    </>
  );
}

export default ClassDay;
