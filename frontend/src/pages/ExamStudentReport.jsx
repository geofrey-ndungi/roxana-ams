import { useEffect, useRef, useState } from "react";
import api from "../api/axios";
import { StudentAvatar } from "../components/StudentCard";
import {
  examName,
  isMissing,
  mark,
  oneDecimal,
  withoutSharedStart,
} from "../utils/examAnalytics";
import ExamLineChart from "./ExamLineChart";

// Keeps the skeleton up long enough to be seen, so a quick answer from the
// server doesn't make it flicker.
const SKELETON_MS = 700;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function TrendSkeleton() {
  return (
    <div className="xa-band xa-trend-skeleton" aria-hidden="true">
      <span className="xa-bone is-title" />
      <svg viewBox="0 0 400 212" preserveAspectRatio="none">
        <path className="xa-grid" d="M0 34H400M0 106H400M0 178H400" />
        <path d="M30 150C75 140 85 118 115 112S165 124 200 98S250 62 285 72S340 60 370 48" />
      </svg>
      <div>
        {[0, 1, 2, 3].map((item) => (
          <span key={item} className="xa-bone" />
        ))}
      </div>
    </div>
  );
}

function Comparison({ student, subject, missing, index }) {
  const value = student.marks[subject.id];
  const average = subject.average_percentage;
  const difference = isMissing(value)
    ? null
    : Math.round((value - average) * 10) / 10;

  return (
    <li style={{ "--i": index }}>
      <span className="xa-compare-name">{subject.name}</span>
      <span className="xa-compare-bar" aria-hidden="true">
        <i style={{ width: `${value ?? 0}%` }} />
        <b style={{ left: `calc(${average}% - 1.5px)` }} />
      </span>
      <strong>{isMissing(value) ? missing : mark(value)}</strong>
      <span className={`xa-compare-gap ${difference < 0 ? "xa-down" : ""}`}>
        {difference === 0 && "Same"}
        {Boolean(difference) &&
          `${oneDecimal(Math.abs(difference))} ${difference < 0 ? "below" : "above"}`}
      </span>
    </li>
  );
}

function ExamStudentReport({ student, analytics, examId, examLabel, position, missing, onBack }) {
  const [exams, setExams] = useState(null);
  const [error, setError] = useState("");
  const rootRef = useRef(null);
  const headingRef = useRef(null);
  const { subjects } = analytics;

  useEffect(() => {
    rootRef.current.scrollIntoView({ block: "start" });
    headingRef.current.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/examination-analytics/", {
        params: { examination: examId, student: student.id },
      }),
      wait(SKELETON_MS),
    ])
      .then(([response]) => {
        if (active) setExams(response.data.exams);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail || "Couldn't load earlier exams."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [examId, student.id]);

  const change = isMissing(student.deviation)
    ? null
    : Math.round(student.deviation * 10) / 10;
  const shortNames = withoutSharedStart(
    (exams ?? []).map((exam) => examName(exam.title, exam.term_label))
  );
  // A student with a deviation has an earlier exam, so its space is kept.
  const showTrend = exams ? exams.length > 1 : !error && change !== null;

  return (
    <div className="xa-report" ref={rootRef}>
      <div className="xa-actions xa-noprint">
        <button type="button" className="xa-button" onClick={onBack}>
          Back to all students
        </button>
        <button type="button" className="xa-button" onClick={() => window.print()}>
          Print this report
        </button>
      </div>

      <header className="xa-report-head">
        <StudentAvatar name={student.name} photo={student.photo} size="large" />
        <div>
          <h1 ref={headingRef} tabIndex={-1}>{student.name}</h1>
          <p>
            {examLabel}.{" "}
            {isMissing(student.mean) ? (
              "No marks."
            ) : (
              <>
                Mean <strong>{oneDecimal(student.mean)}</strong>, position{" "}
                <strong>
                  {position.rank} of {position.outOf}
                </strong>{" "}
                in {analytics.class_name}.
              </>
            )}
            {change === 0 && " Same as the previous exam."}
            {Boolean(change) &&
              ` ${change < 0 ? "Down" : "Up"} ${oneDecimal(
                Math.abs(change)
              )} from the previous exam.`}
          </p>
        </div>
      </header>

      <div className="xa-split">
        <section className="xa-split-main" aria-labelledby="xa-compare-title">
          <div className="xa-section-head">
            <h2 id="xa-compare-title">Compared with the class</h2>
            <div className="xa-key">
              <span>
                <i className="xa-key-student" />
                Student
              </span>
              <span>
                <i className="xa-key-class" />
                Class average
              </span>
            </div>
          </div>
          <ul className="xa-compare">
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
        {showTrend && (
          <div className="xa-split-side">
            {exams ? (
              <ExamLineChart
                title="Mean in each exam"
                digits={1}
                columnWidth={56}
                items={exams.map((exam, index) => ({
                  key: exam.id,
                  label: shortNames[index],
                  value: exam.mean,
                }))}
              />
            ) : (
              <TrendSkeleton />
            )}
          </div>
        )}
      </div>

      {error && <p className="xa-alert" role="alert">{error}</p>}

      {(exams ? exams.length > 0 : !error) && (
        <section className="xa-year" aria-busy={!exams} aria-labelledby="xa-year-title">
          <h2 id="xa-year-title">All exams this year</h2>
          <div className="xa-scroll" tabIndex={0} role="region" aria-labelledby="xa-year-title">
            <table
              className="xa-table xa-year-table"
              style={{ "--xa-min": `${360 + subjects.length * 80}px` }}
            >
              <thead>
                <tr>
                  <th scope="col" className="xa-left">Exam</th>
                  {subjects.map((subject) => (
                    <th key={subject.id} scope="col">{subject.name}</th>
                  ))}
                  {subjects.length > 1 && (
                    <>
                      <th scope="col">Total</th>
                      <th scope="col">Mean</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {!exams &&
                  [0, 1, 2].map((row) => (
                    <tr key={row} className="xa-year-skeleton" aria-hidden="true">
                      <th className="xa-left"><span className="xa-bone" /></th>
                      {subjects.map((subject) => (
                        <td key={subject.id}><span className="xa-bone" /></td>
                      ))}
                      {subjects.length > 1 && (
                        <>
                          <td><span className="xa-bone" /></td>
                          <td><span className="xa-bone" /></td>
                        </>
                      )}
                    </tr>
                  ))}
                {[...(exams ?? [])].reverse().map((exam, index) => (
                  <tr key={exam.id} className="xa-year-row" style={{ "--i": index }}>
                    <th scope="row" className="xa-left">
                      {examName(exam.title, exam.term_label)}
                    </th>
                    {subjects.map((subject) => (
                      <td key={subject.id}>
                        {!isMissing(exam.marks[subject.id])
                          ? mark(exam.marks[subject.id])
                          : exam.subjects.includes(subject.id)
                            ? missing
                            : "–"}
                      </td>
                    ))}
                    {subjects.length > 1 && (
                      <>
                        <td className="xa-soft">{mark(exam.total)}</td>
                        <td className="xa-strong">{oneDecimal(exam.mean)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export default ExamStudentReport;
