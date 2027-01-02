import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import {
  average,
  examOptionsOf,
  isMissing,
  levelGroup,
  mark,
  oneDecimal,
  rankedIn,
  withoutSharedStart,
  withoutTerm,
} from "./examAnalytics";
import ExamLineChart from "./ExamLineChart";
import Trend from "./Trend";
import "./ExamStudentReport.css";

// Keeps the skeleton up long enough to be seen, so a quick answer from the
// server doesn't make it flicker.
const SKELETON_MS = 500;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MEAN = "mean";
const round = (value) => Math.round(value * 10) / 10;
const shortTerm = (label) => label.replace(/\s*\d{4}$/, "");

// Gives each exam the name it goes by inside its own term: "Final"
const withNames = (exams) => {
  const names = withoutSharedStart(
    exams.map((exam) => withoutTerm(exam.title, exam.term_label))
  );
  return exams.map((exam, index) => ({ ...exam, name: names[index] }));
};

/** The exams of this student's year, or undefined while they load. The students next to
    them are loaded too, so going from one to the other doesn't wait. */
function useYear(examId, studentId, neighbourIds) {
  const [years, setYears] = useState({});
  const [failures, setFailures] = useState({});
  const asked = useRef(new Set());
  const isFirst = useRef(true);
  const neighbours = neighbourIds.filter(Boolean).join();

  useEffect(() => {
    const load = (id) => {
      const key = `${examId}-${id}`;
      if (asked.current.has(key)) return Promise.resolve();
      asked.current.add(key);
      const pause = isFirst.current ? SKELETON_MS : 0;
      isFirst.current = false;
      return Promise.all([
        api.get("/examination-analytics/", { params: { examination: examId, student: id } }),
        wait(pause),
      ])
        .then(([{ data }]) => {
          setYears((current) => ({ ...current, [id]: withNames(data.exams) }));
          setFailures((current) => ({ ...current, [id]: false }));
        })
        .catch(() => {
          asked.current.delete(key);
          setFailures((current) => ({ ...current, [id]: true }));
        });
    };
    load(studentId).then(() => neighbours.split(",").filter(Boolean).forEach(load));
  }, [examId, studentId, neighbours]);

  return { exams: years[studentId], failed: Boolean(failures[studentId]) };
}

function Level({ grade }) {
  return grade ? <span className={`xr-level is-${levelGroup(grade)}`}>{grade}</span> : null;
}

function Facts({ student, position, analytics, missing }) {
  const { t } = useTranslation();
  const { levels, subjects } = analytics;
  const isOne = subjects.length === 1;
  const hasMean = !isMissing(student.mean);
  const count = Object.keys(student.marks).length;
  const facts = [
    isOne
      ? [t("exams.mark"), hasMean ? mark(student.mean) : missing]
      : [t("analytics.mean"), hasMean ? oneDecimal(student.mean) : missing],
  ];
  if (hasMean && levels.length) {
    const level = levels.find(({ minimum }) => student.mean >= minimum) ?? levels.at(-1);
    facts.push([t("exams.level"), <Level key="level" grade={level.grade} />]);
  }
  if (hasMean) {
    facts.push([
      t("analytics.position", { where: rankedIn(analytics) }),
      t("common.outOf", { done: position.rank, of: position.outOf }),
    ]);
  }
  if (hasMean && !isMissing(student.points)) {
    facts.push([
      t("exams.points"),
      t("common.outOf", { done: student.points, of: count * levels[0].points }),
    ]);
  }
  if (!isMissing(student.deviation)) {
    facts.push([
      t("analytics.change"),
      <Trend key="change" change={round(student.deviation)} digits={1} size={24} />,
    ]);
  }
  return (
    <dl className="xr-facts">
      {facts.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// What the student has in each learning area, beside the class. Pressing one shows it
// in the chart.
function Areas({ rows, hasLevels, hasPrevious, hasChart, missing, area, onPick }) {
  const { t } = useTranslation();
  const Row = hasChart ? "button" : "div";
  return (
    <section
      className={`xr-areas ${hasLevels ? "" : "no-levels"} ${hasPrevious ? "" : "no-change"}`}
      aria-labelledby="xr-areas-title"
    >
      <div className="ex-head">
        <h2 id="xr-areas-title">{t("exams.learningAreas")}</h2>
        <span className="xr-key" aria-hidden="true">
          <i />
          {t("analytics.classMean")}
        </span>
      </div>
      <div className="xr-area xr-area-heads" aria-hidden="true">
        <span>{t("exams.learningArea")}</span>
        <span>{t("exams.mark")}</span>
        {hasLevels && <span>{t("exams.level")}</span>}
        {hasPrevious && <span>{t("analytics.change")}</span>}
        <span className="xr-bar-head">{t("analytics.comparedWithClass")}</span>
      </div>
      <ul>
        {rows.map((row, index) => {
          const gap = isMissing(row.value) ? null : round(round(row.value) - round(row.average));
          return (
            <li key={row.key} style={{ "--i": index }}>
              <Row
                className={`xr-area ${row.key === MEAN ? "is-mean" : ""}`}
                {...(hasChart && {
                  type: "button",
                  "aria-pressed": area === row.key,
                  onClick: () => onPick(row.key),
                })}
              >
                <span>{row.name}</span>
                <b className={gap === null ? "is-missing" : undefined}>
                  {gap === null ? missing : row.text}
                </b>
                {hasLevels && (
                  <span>
                    <Level grade={row.grade} />
                  </span>
                )}
                {hasPrevious && (
                  <span>
                    {row.change !== null && (
                      <Trend
                        change={row.change}
                        digits={row.key !== MEAN && Number.isInteger(row.change) ? 0 : 1}
                      />
                    )}
                  </span>
                )}
                <span className="xr-bar" aria-hidden="true">
                  <i style={{ transform: `scaleX(${(row.value ?? 0) / 100})` }} />
                  <b style={{ left: `calc(${row.average}% - 1.5px)` }} />
                </span>
                <span className={`xr-gap ${gap < 0 ? "xa-down" : ""}`}>
                  {gap !== null &&
                    (gap === 0
                      ? t("analytics.same")
                      : t(gap < 0 ? "analytics.gapBelow" : "analytics.gapAbove", {
                          gap: oneDecimal(Math.abs(gap)),
                        }))}
                  {gap !== null && (
                    <span className="ui-hidden"> {t("analytics.theClassMean")}</span>
                  )}
                </span>
              </Row>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function YearTable({ exams, subjects, selectedId, missing, canOpen, onPick }) {
  const { t } = useTranslation();
  const hasTotals = subjects.length > 1;
  return (
    <section aria-labelledby="xr-year-title">
      <div className="ex-head">
        <h2 id="xr-year-title">{t("analytics.allExamsThisYear")}</h2>
      </div>
      <div
        className="ui-table-wrap"
        tabIndex={0}
        role="region"
        aria-labelledby="xr-year-title"
      >
        <table
          className="ui-table xr-year"
          style={{ "--xr-min": `${190 + (subjects.length + (hasTotals ? 2 : 0)) * 82}px` }}
        >
          <thead>
            <tr>
              <th scope="col">{t("exams.exam")}</th>
              {subjects.map((subject) => (
                <th key={subject.id} scope="col">
                  {subject.name}
                </th>
              ))}
              {hasTotals && (
                <>
                  <th scope="col">{t("analytics.total")}</th>
                  <th scope="col">{t("analytics.mean")}</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {[...exams].reverse().map((exam) => {
              const isOn = String(exam.id) === selectedId;
              const name = (
                <>
                  {exam.name} <small>{shortTerm(exam.term_label)}</small>
                </>
              );
              return (
                <tr key={exam.id} className={isOn ? "is-on" : undefined}>
                  <th scope="row">
                    {canOpen(exam.id) ? (
                      <button
                        type="button"
                        aria-pressed={isOn}
                        onClick={() => !isOn && onPick(exam.id)}
                      >
                        {name}
                      </button>
                    ) : (
                      name
                    )}
                  </th>
                  {subjects.map((subject) => {
                    const value = exam.marks[subject.id];
                    if (isMissing(value)) {
                      return (
                        <td key={subject.id} className="xa-soft">
                          {exam.subjects.includes(subject.id) ? missing : "–"}
                        </td>
                      );
                    }
                    const isLow = levelGroup(exam.grades[subject.id] ?? "") === "BE";
                    return (
                      <td key={subject.id} className={isLow ? "xr-low" : undefined}>
                        {mark(value)}
                      </td>
                    );
                  })}
                  {hasTotals && (
                    <>
                      <td className="xa-soft">{mark(exam.total)}</td>
                      <td className="xa-strong">{oneDecimal(exam.mean)}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function StudentSkeleton() {
  const { t } = useTranslation();
  const bone = (width, height, margin) => (
    <span className="ui-bone" style={{ width, height, margin }} />
  );
  return (
    <div
      className="ui-panes xa-page ex-page"
      role="status"
      aria-label={t("analytics.loadingStudent")}
    >
      <div className="ex-title xr-title">
        <div>
          <span className="ui-bone xr-photo" />
          <div>
            {bone(180, 20)}
            {bone(70, 12, "10px 0 0")}
          </div>
        </div>
      </div>
      <div className="xr-facts">
        {[1, 2, 3, 4].map((fact) => (
          <div key={fact}>
            {bone(56, 12)}
            {bone(76, 22, "10px 0 0")}
          </div>
        ))}
      </div>
      <div className="ex-row">
        <div className="ex-bones">
          {bone(130, 16, "0 0 32px")}
          {[96, 90, 94, 88, 92, 86].map((width) => (
            <span key={width}>{bone(`${width}%`, 14, "0 0 30px")}</span>
          ))}
        </div>
        <div className="ex-bones xr-chart">
          {bone(150, 16)}
          {bone("100%", 300, "24px 0 0")}
        </div>
      </div>
    </div>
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
  previous,
  next,
  missing,
  backLabel,
  onExamChange,
  onStudentChange,
  onBack,
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState(MEAN);
  // Which way the name comes in: from the side of the button that was pressed
  const [direction, setDirection] = useState(0);
  const headingRef = useRef(null);
  const { subjects, levels } = analytics;
  const examId = String(exam.id);
  const isStale = examId !== shownExamId;
  const { exams, failed } = useYear(shownExamId, student.id, [next?.id, previous?.id]);

  useEffect(() => {
    headingRef.current.focus({ preventScroll: true });
  }, []);

  // An exam from a class they have left may belong to another teacher.
  const canOpen = (id) => examinations.some((item) => item.id === id);
  const isListed = exams?.some((item) => item.id === exam.id);
  const options = examOptionsOf([
    ...(isListed ? [] : withNames([exam])),
    ...[...(exams ?? [])].reverse().filter((item) => canOpen(item.id)),
  ]);

  // With one learning area, its mark is the mean
  const first = subjects.length === 1 ? subjects[0].id : MEAN;
  const area = subjects.some(({ id }) => id === picked) ? picked : first;
  const areaName = subjects.find(({ id }) => id === area)?.name;
  const hasPrevious = !isMissing(student.deviation);
  const hasLevels = levels.length > 0;
  const hasMean = !isMissing(student.mean);

  const rows = subjects.map((subject) => {
    const value = student.marks[subject.id];
    const before = student.previous[subject.id];
    return {
      key: subject.id,
      name: subject.name,
      value,
      text: isMissing(value) ? "" : mark(value),
      grade: student.grades[subject.id],
      average: subject.average_percentage,
      change:
        isMissing(value) || isMissing(before) ? null : round(round(value) - round(before)),
    };
  });
  if (subjects.length > 1 && hasMean) {
    rows.push({
      key: MEAN,
      name: t("analytics.mean"),
      value: student.mean,
      text: oneDecimal(student.mean),
      grade: levels.find(({ minimum }) => student.mean >= minimum)?.grade,
      average: average(
        analytics.students.map(({ mean }) => mean).filter((mean) => !isMissing(mean))
      ),
      change: hasPrevious ? round(student.deviation) : null,
    });
  }

  const items = (exams ?? [])
    .map((item) => ({
      key: String(item.id),
      label: (
        <>
          {item.name}
          <span>{shortTerm(item.term_label)}</span>
        </>
      ),
      value: area === MEAN ? item.mean : item.marks[area],
      previous: area === MEAN ? item.class_mean : item.class_marks[area],
    }))
    .filter(({ value }) => !isMissing(value));
  const isWhole = area !== MEAN && items.every(({ value }) => Number.isInteger(value));
  // One exam is not a line yet, and the table would only repeat it
  const hasYear = exams?.length > 1;

  const go = (to, way) => {
    if (!to) return;
    setDirection(way);
    onStudentChange(to.id);
  };

  return (
    <div className="ui-panes xa-page ex-page xr-page">
      <header className="ex-title xr-title">
        <div className="xr-who">
          <button type="button" className="ui-link ui-back xa-noprint" onClick={onBack}>
            <ChevronLeft size={18} strokeWidth={2.2} aria-hidden="true" />
            {backLabel}
          </button>
          <div key={student.id} className="xr-name" style={{ "--from": `${direction * 14}px` }}>
            <Avatar name={student.name} photo={student.photo} size="medium" />
            <div>
              <h1 ref={headingRef} tabIndex={-1}>
                {student.name}
              </h1>
              <p className="ui-soft">{analytics.class_name}</p>
            </div>
          </div>
          <span className="ui-hidden" aria-live="polite">
            {direction !== 0 && student.name}
          </span>
        </div>
        <div>
          <div className="xr-steps xa-noprint">
            <button
              type="button"
              aria-label={t("common.previousStudent")}
              title={previous?.name}
              aria-disabled={!previous}
              onClick={() => go(previous, -1)}
            >
              <ChevronLeft size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t("common.nextStudent")}
              title={next?.name}
              aria-disabled={!next}
              onClick={() => go(next, 1)}
            >
              <ChevronRight size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
          <CustomDropdown
            isSmall
            fits
            className="ex-picker"
            label={t("exams.exam")}
            value={examId}
            search={t("exams.searchExams")}
            options={options}
            onChange={onExamChange}
          />
          <button
            type="button"
            className="ui-button is-beside-new xa-noprint"
            onClick={() => window.print()}
          >
            {t("common.print")}
          </button>
        </div>
      </header>

      <div className={`ex-content ${isStale ? "is-stale" : ""}`} aria-busy={isStale}>
        <Facts student={student} position={position} analytics={analytics} missing={missing} />
        <div className="ex-row">
          <Areas
            rows={rows}
            hasLevels={hasLevels}
            hasPrevious={hasPrevious}
            hasChart={hasYear}
            missing={missing}
            area={area}
            onPick={setPicked}
          />
          {!exams && !failed && (
            <div
              className="ex-bones xr-chart"
              role="status"
              aria-label={t("analytics.loadingOthers")}
            >
              <span className="ui-bone" style={{ width: 150, height: 16 }} />
              <span className="ui-bone" style={{ height: 300, marginTop: 24 }} />
            </div>
          )}
          {failed && !exams && (
            <p className="xr-chart xr-failed" role="alert">
              {t("analytics.othersFailed")}
            </p>
          )}
          {hasYear && (
            <div className="xr-chart">
              {items.length > 0 ? (
                <ExamLineChart
                  title={t("analytics.thisYearIn", { name: areaName ?? t("analytics.mean") })}
                  names={[student.name.split(" ")[0], t("analytics.classMean")]}
                  items={items}
                  selected={examId}
                  height={300}
                  columnWidth={72}
                  digits={isWhole ? 0 : 1}
                />
              ) : (
                <p className="xr-failed">{t("analytics.noMarksIn", { name: areaName })}</p>
              )}
            </div>
          )}
        </div>
        {hasYear && (
          <YearTable
            exams={exams}
            subjects={subjects}
            selectedId={examId}
            missing={missing}
            canOpen={canOpen}
            onPick={onExamChange}
          />
        )}
      </div>
    </div>
  );
}

export default ExamStudentReport;
