import { useMemo, useState } from "react";
import CustomDropdown from "../components/CustomDropdown";
import { StudentAvatar } from "../components/StudentCard";
import {
  absentSubjects,
  examName,
  isMissing,
  LEVEL_NAMES,
  levelGroup,
  levelRange,
  mark as formatMark,
  summarise,
  withoutSharedStart,
} from "../utils/examAnalytics";
import LevelLineChart from "./LevelLineChart";
import "./ExamAnalytics.css";
import "./StudentExamAnalytics.css";

const toNumber = (value) => (isMissing(value) ? null : Number(value));

const yearOf = (termLabel) => termLabel.match(/\d{4}/)?.[0];

// "Term 3 2026 Final" in "Term 3 2026" -> "Final"
const withoutTerm = (title, termLabel) =>
  title
    .replace(termLabel, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,-]+|[\s,-]+$/g, "") || title;

function Summary({ marks, levels }) {
  return (
    <dl className="mr-summary">
      {summarise(marks, levels).map(([value, label]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function LearningAreas({ marks, absent }) {
  return (
    <section className="mr-areas" aria-labelledby="mr-areas-title">
      <h2 id="mr-areas-title">Learning areas</h2>
      <table className="xa-table">
        <thead>
          <tr>
            <th scope="col" className="xa-left">Learning area</th>
            <th scope="col">Exam mark</th>
            <th scope="col">Points</th>
            <th scope="col">Level</th>
          </tr>
        </thead>
        <tbody>
          {marks.map((mark) => (
            <tr key={mark.subject}>
              <th scope="row" className="xa-left">{mark.subject_name}</th>
              <td className="xa-strong">{formatMark(mark.value)}</td>
              <td>{mark.points ?? "–"}</td>
              <td>{mark.grade ?? "–"}</td>
            </tr>
          ))}
          {absent.map((subject) => (
            <tr key={subject.subject}>
              <th scope="row" className="xa-left">{subject.subject_name}</th>
              <td className="xa-soft">Absent</td>
              <td>–</td>
              <td>–</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function LevelKey({ levels }) {
  return (
    <section aria-labelledby="mr-levels-title">
      <h2 id="mr-levels-title">What the levels mean</h2>
      <table className="xa-table mr-levels">
        <thead>
          <tr>
            <th scope="col" className="xa-left">Level</th>
            <th scope="col" className="xa-left">Marks</th>
            <th scope="col" className="xa-left">Points</th>
          </tr>
        </thead>
        <tbody>
          {levels.map((level, index) => {
            const group = levelGroup(level.grade);
            return (
              <tr key={level.grade}>
                <th scope="row" className="xa-left">
                  <span className="mr-level">
                    <i className={`mr-${group}`} aria-hidden="true" />
                    {level.grade}
                    <span>{LEVEL_NAMES[group]}</span>
                  </span>
                </th>
                <td className="xa-left">{levelRange(levels, index)}</td>
                <td className="xa-left">{level.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Results({ result }) {
  const [showClass, setShowClass] = useState(true);
  const { examination } = result;
  const history = result.student_analytics?.history ?? [];
  const levels = result.levels ?? [];

  const marks = result.marks
    .map((mark) => ({ ...mark, value: Number(mark.percentage) }))
    .sort((a, b) => b.value - a.value);
  const absent = absentSubjects(examination, marks);

  const position = history.findIndex((exam) => exam.id === examination.id);
  const inExam = (exam, subject) =>
    exam?.subjects.find((item) => item.subject === subject);
  const areas = marks.map((mark) => ({
    key: mark.subject,
    label: mark.subject_name,
    value: mark.value,
    previous: toNumber(
      inExam(history[position - 1], mark.subject)?.student_percentage
    ),
    average: toNumber(
      inExam(history[position], mark.subject)?.class_average_percentage
    ),
  }));

  const year = yearOf(examination.term_label);
  const exams = history
    .slice(0, position + 1)
    .filter((exam) => yearOf(exam.term_label) === year);
  const titles = withoutSharedStart(
    exams.map((exam) => withoutTerm(exam.title, exam.term_label))
  );

  return (
    <>
      <Summary marks={marks} levels={levels} />

      <LevelLineChart
        title="My marks in each learning area"
        items={areas}
        levels={levels}
        height={266}
        toTop
        showAverage={showClass}
        onToggleAverage={() => setShowClass((shown) => !shown)}
      />

      <LearningAreas marks={marks} absent={absent} />

      <div className="xa-split xa-after">
        {exams.length > 1 && (
          <div className="xa-split-main">
            <LevelLineChart
              title="My mean this year"
              items={exams.map((exam, index) => ({
                key: exam.id,
                label: exam.term_label.replace(year, "").trim(),
                detail: titles[index],
                value: Number(exam.student_average_percentage),
                average: Number(exam.class_average_percentage),
              }))}
              levels={levels}
              height={206}
              columnWidth={80}
              showAverage={showClass}
              showValues
            />
          </div>
        )}
        <div className="xa-split-side mr-side">
          <section aria-labelledby="mr-comment-title">
            <h2 id="mr-comment-title">Comment from your class teacher</h2>
            <p className="mr-comment">No comment yet.</p>
          </section>
          {levels.length > 0 && <LevelKey levels={levels} />}
        </div>
      </div>
    </>
  );
}

function StudentExamAnalytics({
  user,
  examinations,
  selectedId,
  result,
  resultExamId,
  loading,
  error,
  onExamChange,
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  const isCurrent = Boolean(result) && resultExamId === String(selectedId);
  const options = useMemo(
    () =>
      examinations.map((exam) => ({
        value: String(exam.id),
        label: examName(exam.title, exam.term_label),
      })),
    [examinations]
  );
  const className =
    examinations.find((exam) => String(exam.id) === String(selectedId))
      ?.class_name ?? user.school_class;
  const hasMarks = isCurrent && result.marks.length > 0;

  const download = async () => {
    setDownloading(true);
    setDownloadError("");
    try {
      const { createReportCard } = await import("../utils/reportCardPdf");
      const { pdf, fileName } = await createReportCard({
        name: user.full_name,
        result,
        marks: result.marks,
      });
      pdf.save(fileName);
    } catch (requestError) {
      console.error(requestError);
      setDownloadError("Couldn't download the report card. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  let content = null;
  if (loading || (selectedId && !result && !error)) {
    content = (
      <div className="xa-skeleton" role="status" aria-label="Loading results">
        <div />
        <div />
        <div />
      </div>
    );
  } else if (result && (isCurrent || !error)) {
    // While another exam loads, the last one stays on screen, dimmed.
    content = (
      <div className={isCurrent ? undefined : "is-stale"} aria-busy={!isCurrent}>
        {result.marks.length ? (
          <Results result={result} />
        ) : (
          <section className="xa-empty">
            <h2>No marks yet</h2>
          </section>
        )}
      </div>
    );
  } else if (!error) {
    content = (
      <section className="xa-empty">
        <h2>No results yet</h2>
      </section>
    );
  }

  return (
    <div className="xa-page">
      <header className="xa-header">
        <div className="mr-student">
          <StudentAvatar name={user.full_name} photo={user.photo} size="large" />
          <div>
            <h1>{user.full_name}</h1>
            {className && <p>{className}</p>}
          </div>
        </div>
        {options.length > 0 && (
          <div className="xa-actions">
            <CustomDropdown
              className="xa-picker mr-picker"
              label="Exam"
              value={selectedId}
              options={options}
              onChange={onExamChange}
            />
            <button
              type="button"
              className="xa-button xa-noprint"
              onClick={download}
              disabled={!hasMarks || downloading}
            >
              Download report card
            </button>
          </div>
        )}
      </header>

      {(error || downloadError) && (
        <p className="xa-alert" role="alert">{error || downloadError}</p>
      )}
      {content}
    </div>
  );
}

export default StudentExamAnalytics;
