import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  Minus,
  Printer,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import {
  isMissing,
  levelGroup,
  mark,
  oneDecimal,
  withoutSharedStart,
  withoutTerm,
} from "./examAnalytics";
import StudentMeanChart from "./StudentMeanChart";
import "./ExamStudentReport.css";

// Keeps the skeleton up long enough to be seen, so a quick answer from the
// server doesn't make it flicker.
const SKELETON_MS = 700;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const round = (value) => Math.round(value * 10) / 10;

// Gives each exam the name it goes by inside its own term: "Final"
const withNames = (exams) => {
  const names = withoutSharedStart(
    exams.map((exam) => withoutTerm(exam.title, exam.term_label))
  );
  return exams.map((exam, index) => ({ ...exam, name: names[index] }));
};

function Comparison({ student, subject, missing, index }) {
  const value = student.marks[subject.id];
  const average = subject.average_percentage;
  const gap = isMissing(value) ? null : round(value - average);

  return (
    <li style={{ "--i": index }}>
      <span className="xr-subject">{subject.name}</span>
      <span className="xr-bar" aria-hidden="true">
        <i style={{ width: `${value ?? 0}%` }} />
        <b style={{ left: `calc(${average}% - 1.5px)` }} />
      </span>
      <strong className={gap === null ? "is-missing" : undefined}>
        {gap === null ? missing : mark(value)}
      </strong>
      <span className={`xr-gap ${gap < 0 ? "xa-down" : ""}`}>
        {gap !== null &&
          `${gap < 0 ? "−" : gap > 0 ? "+" : ""}${oneDecimal(Math.abs(gap))}`}
      </span>
      <span className="ui-hidden">Class mean {oneDecimal(average)}</span>
    </li>
  );
}

// How far the mean moved since the exam before
function Change({ value }) {
  const change = round(value);
  const [Icon, tone, word] =
    change > 0
      ? [TrendingUp, "is-up", "Up"]
      : change < 0
        ? [TrendingDown, "is-down", "Down"]
        : [Minus, "", "No change"];
  return (
    <span className={`xr-change ${tone}`}>
      <Icon size={26} strokeWidth={2.2} aria-hidden="true" />
      <span className="ui-hidden">{word} </span>
      {change !== 0 && oneDecimal(Math.abs(change))}
    </span>
  );
}

function YearTable({ exams, subjects, missing }) {
  const hasTotals = subjects.length > 1;
  const columns = subjects.length + (hasTotals ? 2 : 0);

  return (
    <section
      className="ui-card has-rows xr-all"
      aria-busy={!exams}
      aria-labelledby="xr-year-title"
    >
      <h2 className="ui-heading" id="xr-year-title">
        All exams this year
      </h2>
      <div
        className="ui-table-wrap"
        tabIndex={0}
        role="region"
        aria-labelledby="xr-year-title"
      >
        <table
          className="ui-table xr-year"
          style={{ "--xr-min": `${150 + columns * 82}px` }}
        >
          <thead>
            <tr>
              <th scope="col">Exam</th>
              {hasTotals && (
                <>
                  <th scope="col">Mean</th>
                  <th scope="col">Total</th>
                </>
              )}
              {subjects.map((subject) => (
                <th key={subject.id} scope="col">
                  {subject.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!exams &&
              [0, 1, 2].map((row) => (
                <tr key={row} aria-hidden="true">
                  <th>
                    <span className="ui-bone" />
                  </th>
                  {Array.from({ length: columns }, (_, index) => (
                    <td key={index}>
                      <span className="ui-bone" />
                    </td>
                  ))}
                </tr>
              ))}
            {[...(exams ?? [])].reverse().map((exam) => (
              <tr key={exam.id}>
                <th scope="row">
                  {exam.name}
                  <small>{exam.term_label}</small>
                </th>
                {hasTotals && (
                  <>
                    <td className="xa-strong">{oneDecimal(exam.mean)}</td>
                    <td>{mark(exam.total)}</td>
                  </>
                )}
                {subjects.map((subject) => {
                  const value = exam.marks[subject.id];
                  if (isMissing(value)) {
                    return (
                      <td key={subject.id} className="xa-soft">
                        {exam.subjects.includes(subject.id) ? missing : "–"}
                      </td>
                    );
                  }
                  const isLow =
                    levelGroup(exam.grades[subject.id] ?? "") === "BE";
                  return (
                    <td key={subject.id} className={isLow ? "xr-low" : undefined}>
                      {mark(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// exam is the one chosen. While it loads, the page still shows the marks of
// the last one, shownExamId, dimmed.
function ExamStudentReport({
  student,
  analytics,
  exam,
  shownExamId,
  examinations,
  position,
  missing,
  onExamChange,
  onBack,
}) {
  const [exams, setExams] = useState(null);
  const [error, setError] = useState("");
  const rootRef = useRef(null);
  const headingRef = useRef(null);
  const { subjects } = analytics;
  const isStale = String(exam.id) !== shownExamId;

  useEffect(() => {
    rootRef.current.scrollIntoView({ block: "start" });
    headingRef.current.focus({ preventScroll: true });
  }, []);

  const hasLoaded = useRef(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/examination-analytics/", {
        params: { examination: shownExamId, student: student.id },
      }),
      wait(hasLoaded.current ? 0 : SKELETON_MS),
    ])
      .then(([response]) => {
        if (!active) return;
        hasLoaded.current = true;
        setExams(withNames(response.data.exams));
        setError("");
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail ||
              "Couldn't load the other exams this year."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [shownExamId, student.id]);

  // An exam from a class they have left may belong to another teacher.
  const canOpen = (id) => examinations.some((item) => item.id === id);
  const chosen = exams?.some((item) => item.id === exam.id)
    ? []
    : withNames([exam]);
  const options = [
    ...chosen,
    ...[...(exams ?? [])].reverse().filter((item) => canOpen(item.id)),
  ].map((item) => ({
    value: String(item.id),
    label: [...new Set([item.name, item.term_label])].join(", "),
  }));

  const hasMean = !isMissing(student.mean);

  return (
    <div className="xa-report" ref={rootRef}>
      <button type="button" className="ui-link ui-back xa-noprint" onClick={onBack}>
        <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        Students
      </button>

      <header className="ui-identity xr-head">
        <Avatar name={student.name} photo={student.photo} size="huge" />
        <div>
          <h1 className="ui-title" ref={headingRef} tabIndex={-1}>
            {student.name}
          </h1>
          <p className="ui-sub">
            {analytics.class_name}
            {hasMean && `, position ${position.rank} of ${position.outOf}`}
          </p>
        </div>
        <span className="ui-actions">
          <CustomDropdown
            fits
            className="xr-picker"
            label="Exam"
            value={String(exam.id)}
            options={options}
            onChange={onExamChange}
          />
          <button
            type="button"
            className="ui-button is-white xa-noprint"
            onClick={() => window.print()}
          >
            <Printer size={20} strokeWidth={1.8} aria-hidden="true" />
            Print
          </button>
        </span>
      </header>

      <div className={`ui-stack ${isStale ? "is-stale" : ""}`} aria-busy={isStale}>
        <div className="ui-row">
          <section className="ui-card xr-compare" aria-labelledby="xr-compare-title">
            <div className="ui-card-head">
              <h2 className="ui-heading" id="xr-compare-title">
                Compared with the class
              </h2>
              <div className="xc-key" aria-hidden="true">
                <span>
                  <i className="xr-key-student" />
                  {student.name.split(" ")[0]}
                </span>
                <span>
                  <i className="xr-key-class" />
                  Class mean
                </span>
              </div>
            </div>
            <ul>
              {subjects.map((subject, index) => (
                <Comparison
                  key={subject.id}
                  index={index}
                  student={student}
                  subject={subject}
                  missing={missing}
                />
              ))}
            </ul>
          </section>

          <section className="ui-card xr-mean" aria-labelledby="xr-mean-title">
            <div className="ui-card-head">
              <h2 className="ui-heading" id="xr-mean-title">
                Mean marks
              </h2>
            </div>
            <p className="xr-mean-now">
              <strong>{hasMean ? oneDecimal(student.mean) : "–"}</strong>
              {!isMissing(student.deviation) && <Change value={student.deviation} />}
            </p>
            {!exams && !error && (
              <span className="ui-bone xr-chart-bone" aria-hidden="true" />
            )}
            {exams?.length > 1 && (
              <StudentMeanChart
                exams={exams}
                selectedId={shownExamId}
                canOpen={canOpen}
                onSelect={onExamChange}
              />
            )}
          </section>
        </div>

        {error && (
          <p className="ui-notice is-error" role="alert">
            {error}
          </p>
        )}
        {(exams ? exams.length > 0 : !error) && (
          <YearTable exams={exams} subjects={subjects} missing={missing} />
        )}
      </div>
    </div>
  );
}

export default ExamStudentReport;
