import { useEffect, useRef, useState } from "react";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import {
  examName,
  isMissing,
  mark,
  oneDecimal,
  withoutSharedStart,
} from "./examAnalytics";
import ExamLineChart from "./ExamLineChart";

// Keeps the skeleton up long enough to be seen, so a quick answer from the
// server doesn't make it flicker.
const SKELETON_MS = 700;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

function ExamStudentReport({
  student,
  analytics,
  examId,
  examLabel,
  position,
  missing,
  onBack,
}) {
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
            requestError.response?.data?.detail ||
              "Couldn't load earlier exams."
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
      <div className="ui-actions xa-noprint">
        <button type="button" className="ui-button" onClick={onBack}>
          All students
        </button>
        <button
          type="button"
          className="ui-button"
          onClick={() => window.print()}
        >
          Print
        </button>
      </div>

      <header className="ui-header ui-identity">
        <Avatar name={student.name} photo={student.photo} size="huge" />
        <div>
          <h1 className="ui-title" ref={headingRef} tabIndex={-1}>
            {student.name}
          </h1>
          <p className="ui-sub xa-sentence">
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

      <div className="ui-stack">
        <div className="ui-row xa-lower">
          <section
            className="ui-card xa-main"
            aria-labelledby="xa-compare-title"
          >
            <div className="ui-card-head">
              <h2 className="ui-heading" id="xa-compare-title">
                Compared with the class
              </h2>
              <div className="xc-key">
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
            <div className="xa-side">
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
                <span
                  className="ui-bone is-card"
                  style={{ "--height": "330px" }}
                />
              )}
            </div>
          )}
        </div>

        {error && (
          <p className="ui-notice is-error" role="alert">
            {error}
          </p>
        )}

        {(exams ? exams.length > 0 : !error) && (
          <section
            className="ui-card has-rows"
            aria-busy={!exams}
            aria-labelledby="xa-year-title"
          >
            <h2 className="ui-heading" id="xa-year-title">
              All exams this year
            </h2>
            <div
              className="ui-table-wrap"
              tabIndex={0}
              role="region"
              aria-labelledby="xa-year-title"
            >
              <table
                className="ui-table xa-year"
                style={{ "--xa-min": `${360 + subjects.length * 80}px` }}
              >
                <thead>
                  <tr>
                    <th scope="col">Exam</th>
                    {subjects.map((subject) => (
                      <th key={subject.id} scope="col">
                        {subject.name}
                      </th>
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
                      <tr key={row} aria-hidden="true">
                        <th>
                          <span className="ui-bone xa-bone" />
                        </th>
                        {subjects.map((subject) => (
                          <td key={subject.id}>
                            <span className="ui-bone xa-bone" />
                          </td>
                        ))}
                        {subjects.length > 1 && (
                          <>
                            <td>
                              <span className="ui-bone xa-bone" />
                            </td>
                            <td>
                              <span className="ui-bone xa-bone" />
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  {[...(exams ?? [])].reverse().map((exam) => (
                    <tr key={exam.id}>
                      <th scope="row">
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
    </div>
  );
}

export default ExamStudentReport;
