import { useMemo, useState } from "react";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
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
  withoutTerm,
} from "./examAnalytics";
import LevelLineChart from "./LevelLineChart";
import "./ExamAnalytics.css";
import "./StudentExamAnalytics.css";

const toNumber = (value) => (isMissing(value) ? null : Number(value));

const yearOf = (termLabel) => termLabel.match(/\d{4}/)?.[0];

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
    <section className="mr-areas">
      <h2>Learning areas</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Learning area</th>
            <th scope="col">Exam mark</th>
            <th scope="col">Points</th>
            <th scope="col">Level</th>
          </tr>
        </thead>
        <tbody>
          {marks.map((mark) => (
            <tr key={mark.subject}>
              <th scope="row">{mark.subject_name}</th>
              <td>
                <b>{formatMark(mark.value)}</b>
              </td>
              <td>{mark.points ?? "–"}</td>
              <td className={mark.grade ? `is-${levelGroup(mark.grade)}` : undefined}>
                {mark.grade ?? "–"}
              </td>
            </tr>
          ))}
          {absent.map((subject) => (
            <tr key={subject.subject}>
              <th scope="row">{subject.subject_name}</th>
              <td className="ui-soft">Absent</td>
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
    <section className="mr-section mr-levels">
      <h2>What the levels mean</h2>
      <table>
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
                  <b className={`is-${group}`}>{level.grade}</b>
                  {LEVEL_NAMES[group]}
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
    <>
      <Summary marks={marks} levels={levels} />

      <LevelLineChart
        title="My marks in each learning area"
        items={areas}
        levels={levels}
        height={240}
        toTop
        showAverage={showClass}
        onToggleAverage={() => setShowClass((shown) => !shown)}
      />

      <div className="mr-columns">
        <div>
          <LearningAreas marks={marks} absent={absent} />
          <section className="mr-section">
            <h2>Comment from your class teacher</h2>
            <p className="ui-soft">No comment yet</p>
          </section>
        </div>
        <div>
          {exams.length > 1 && (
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
              height={196}
              columnWidth={64}
              showAverage={showClass}
              showValues
            />
          )}
          {levels.length > 0 && <LevelKey levels={levels} />}
        </div>
      </div>
    </>
  );
}

// The same lines as the page, so nothing moves when the marks arrive
function Loading() {
  const bone = (width, height, margin = 0) => (
    <span className="ui-bone" style={{ width, height, margin }} />
  );
  const rows = [70, 52, 64, 58, 46].map((width) => (
    <span key={width}>{bone(`${width}%`, 12, "0 0 32px")}</span>
  ));
  return (
    <div role="status" aria-label="Loading results">
      <div className="mr-summary">
        {[1, 2, 3, 4].map((item) => (
          <div key={item}>
            {bone(80, 12, "4px 0 10px")}
            {bone(64, 26, "0 0 4px")}
          </div>
        ))}
      </div>
      <div className="mr-section">
        {bone(220, 16, "3px 0 22px")}
        {bone("100%", 246)}
      </div>
      <div className="mr-columns">
        <div className="mr-section">
          {bone(120, 16, "3px 0 30px")}
          {rows}
        </div>
        <div className="mr-section">
          {bone(140, 16, "3px 0 22px")}
          {bone("100%", 196)}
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
    content = <Loading />;
  } else if (result && (isCurrent || !error)) {
    // While another exam loads, the last one stays on screen, dimmed.
    content = (
      <div
        className={`mr-results ${isCurrent ? "" : "is-stale"}`}
        aria-busy={!isCurrent}
      >
        {result.marks.length ? (
          <Results result={result} />
        ) : (
          <section className="ui-message mr-message">
            <h2>No marks yet</h2>
          </section>
        )}
      </div>
    );
  } else if (!error) {
    content = (
      <section className="ui-message mr-message">
        <h2>No results yet</h2>
      </section>
    );
  }

  return (
    <div className="ui-panes xa-page mr-page">
      <header className="mr-head">
        <div>
          <Avatar name={user.full_name} photo={user.photo} size="medium" />
          <div>
            <h1>{user.full_name}</h1>
            {className && <p className="ui-soft">{className}</p>}
          </div>
        </div>
        {options.length > 0 && (
          <div>
            <CustomDropdown
              isSmall
              className="mr-picker"
              label="Exam"
              value={selectedId}
              options={options}
              onChange={onExamChange}
            />
            <button
              type="button"
              className="ui-button is-beside-new xa-noprint"
              onClick={download}
              disabled={!hasMarks || downloading}
              aria-busy={downloading}
            >
              Download report card
            </button>
          </div>
        )}
      </header>

      {(error || downloadError) && (
        <p className="ui-error mr-error" role="alert">
          {error || downloadError}
        </p>
      )}
      {content}
    </div>
  );
}

export default StudentExamAnalytics;
