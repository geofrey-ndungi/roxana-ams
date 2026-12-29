import { useMemo, useState } from "react";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import PageSkeleton from "../../components/PageSkeleton";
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
} from "./examAnalytics";
import LevelLineChart from "./LevelLineChart";
import "./ExamAnalytics.css";
import "./StudentExamAnalytics.css";

const LEVEL_TONES = {
  EE: "is-green",
  ME: "is-blue",
  AE: "is-orange",
  BE: "is-red",
};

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
    <section className="ui-card" aria-label="Summary">
      <dl className="ui-figures">
        {summarise(marks, levels).map(([value, label]) => (
          <div key={label}>
            <dd>{value}</dd>
            <dt>{label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

function LearningAreas({ marks, absent }) {
  return (
    <section className="ui-card has-rows" aria-labelledby="mr-areas-title">
      <h2 className="ui-heading" id="mr-areas-title">
        Learning areas
      </h2>
      <table className="ui-table">
        <thead>
          <tr>
            <th scope="col">Learning area</th>
            <th scope="col" className="is-number">
              Exam mark
            </th>
            <th scope="col" className="is-number">
              Points
            </th>
            <th scope="col" className="is-number">
              Level
            </th>
          </tr>
        </thead>
        <tbody>
          {marks.map((mark) => (
            <tr key={mark.subject}>
              <th scope="row">{mark.subject_name}</th>
              <td className="is-number xa-strong">{formatMark(mark.value)}</td>
              <td className="is-number">{mark.points ?? "–"}</td>
              <td className="is-number">{mark.grade ?? "–"}</td>
            </tr>
          ))}
          {absent.map((subject) => (
            <tr key={subject.subject}>
              <th scope="row">{subject.subject_name}</th>
              <td className="is-number xa-soft">Absent</td>
              <td className="is-number">–</td>
              <td className="is-number">–</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function LevelKey({ levels }) {
  return (
    <section className="ui-card has-rows" aria-labelledby="mr-levels-title">
      <h2 className="ui-heading" id="mr-levels-title">
        What the levels mean
      </h2>
      <table className="ui-table">
        <thead>
          <tr>
            <th scope="col">Level</th>
            <th scope="col">Marks</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {levels.map((level, index) => {
            const group = levelGroup(level.grade);
            return (
              <tr key={level.grade}>
                <th scope="row">
                  <span className="mr-level">
                    <i
                      className={`ui-dot ${LEVEL_TONES[group]}`}
                      aria-hidden="true"
                    />
                    {level.grade}
                    <span className="ui-soft">{LEVEL_NAMES[group]}</span>
                  </span>
                </th>
                <td>{levelRange(levels, index)}</td>
                <td>{level.points}</td>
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
    <div className="ui-stack">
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

      <div className="ui-row xa-lower">
        {exams.length > 1 && (
          <div className="xa-main">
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
        <div className="ui-stack xa-side">
          <section className="ui-card" aria-labelledby="mr-comment-title">
            <h2 className="ui-heading" id="mr-comment-title">
              Comment from your class teacher
            </h2>
            <p className="ui-soft mr-comment">No comment yet.</p>
          </section>
          {levels.length > 0 && <LevelKey levels={levels} />}
        </div>
      </div>
    </div>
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
      const { createReportCard } = await import("./reportCardPdf");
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
      <PageSkeleton
        label="Loading results"
        hasTitle={false}
        cards={[110, 380, 480]}
      />
    );
  } else if (result && (isCurrent || !error)) {
    // While another exam loads, the last one stays on screen, dimmed.
    content = (
      <div
        className={isCurrent ? "ui-enter" : "is-stale"}
        aria-busy={!isCurrent}
      >
        {result.marks.length ? (
          <Results result={result} />
        ) : (
          <section className="ui-message">
            <h2>No marks yet</h2>
          </section>
        )}
      </div>
    );
  } else if (!error) {
    content = (
      <section className="ui-message">
        <h2>No results yet</h2>
      </section>
    );
  }

  return (
    <div className="ui-page xa-page">
      <header className="ui-header">
        <div className="mr-student">
          <Avatar name={user.full_name} photo={user.photo} size="large" />
          <div>
            <h1 className="ui-title">{user.full_name}</h1>
            {className && <p className="ui-sub">{className}</p>}
          </div>
        </div>
        {options.length > 0 && (
          <div className="ui-actions">
            <CustomDropdown
              className="xa-picker"
              label="Exam"
              value={selectedId}
              options={options}
              onChange={onExamChange}
            />
            <button
              type="button"
              className="ui-button xa-noprint"
              onClick={download}
              disabled={!hasMarks || downloading}
            >
              Download report card
            </button>
          </div>
        )}
      </header>

      {(error || downloadError) && (
        <p className="ui-notice is-error" role="alert">
          {error || downloadError}
        </p>
      )}
      {content}
    </div>
  );
}

export default StudentExamAnalytics;
