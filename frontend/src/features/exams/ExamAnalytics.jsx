import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useOutletContext, useSearchParams } from "react-router-dom";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import PageSkeleton from "../../components/PageSkeleton";
import SearchField from "../../components/SearchField";
import { examName, isMissing, mark, oneDecimal } from "./examAnalytics";
import ExamLineChart from "./ExamLineChart";
import ExamStudentReport from "./ExamStudentReport";
import "./ExamAnalytics.css";

// Long classes open with the first rows only. Sorting, the filter and printing
// still cover everyone.
const FIRST_ROWS = 10;
const LONGEST_FULL_LIST = 15;

const PLACES = ["1st", "2nd", "3rd"];

// Grades 7-9 split each level in two (EE1, EE2...), so levels are matched on
// their first two letters.
const LEVELS = [
  { code: "BE", name: "Below" },
  { code: "AE", name: "Approaching" },
  { code: "ME", name: "Meeting" },
  { code: "EE", name: "Exceeding" },
];
const SIDES = [LEVELS.slice(0, 2), LEVELS.slice(2)];

const countLevel = (subject, code) =>
  subject.grade_distribution
    .filter((item) => item.grade.startsWith(code))
    .reduce((sum, item) => sum + item.students, 0);

const byAverage = (subjects) =>
  [...subjects].sort((a, b) => b.average_percentage - a.average_percentage);

// Students with marks, best total first. Equal totals share a position.
function rankStudents(students) {
  const ranked = students
    .filter((student) => !isMissing(student.total))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const positions = new Map();
  ranked.forEach((student, index) => {
    const before = ranked[index - 1];
    positions.set(
      student.id,
      before?.total === student.total ? positions.get(before.id) : index + 1
    );
  });
  return { ranked, positions };
}

function Deviation({ value }) {
  if (isMissing(value)) return "–";
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return "0.0";
  return (
    <span className={rounded > 0 ? "xa-up" : "xa-down"}>
      {rounded > 0 ? "+" : "−"}
      {oneDecimal(Math.abs(rounded))}
    </span>
  );
}

function TopStudents({ ranked, positions, onOpen }) {
  return (
    <section className="xa-top" aria-labelledby="xa-top-title">
      <h2 className="ui-heading" id="xa-top-title">
        Top students
      </h2>
      <ol>
        {ranked.slice(0, 3).map((student) => (
          <li key={student.id} className="ui-card">
            <Avatar name={student.name} photo={student.photo} size="large" />
            <div>
              <button
                type="button"
                className="ui-open"
                onClick={() => onOpen(student.id)}
              >
                {student.name}
              </button>
              <p className="xa-top-total">
                <b>{mark(student.total)}</b> marks
              </p>
              <span>
                {PLACES[positions.get(student.id) - 1]}
                {!isMissing(student.points) &&
                  `, ${student.points} ${student.points === 1 ? "point" : "points"}`}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function StudentMarks({
  students,
  subjects,
  positions,
  hasPrevious,
  missing,
  view,
  onViewChange,
  onOpen,
}) {
  const { sort, query, showAll } = view;
  const moreRef = useRef(null);
  const rowRefs = useRef(new Map());
  const previousTops = useRef(null);

  // With one learning area the total and mean would only repeat the mark.
  const columns = [
    ...subjects.map((subject) => ({
      key: `subject-${subject.id}`,
      label: subject.name,
      value: (student) => student.marks[subject.id],
      show: (value) => mark(value),
      missing,
      grade: (student) => student.grades[subject.id],
    })),
    ...(subjects.length > 1
      ? [
          {
            key: "total",
            label: "Total",
            value: (student) => student.total,
            show: mark,
            className: "xa-soft",
          },
          {
            key: "mean",
            label: "Mean",
            value: (student) => student.mean,
            show: oneDecimal,
            className: "xa-strong",
          },
        ]
      : []),
    ...(hasPrevious
      ? [
          {
            key: "deviation",
            label: "Dev",
            value: (student) => student.deviation,
            show: (value) => <Deviation value={value} />,
            className: "xa-dev",
          },
        ]
      : []),
  ];
  const sortKey =
    sort.key === "name" || columns.some((column) => column.key === sort.key)
      ? sort.key
      : columns[0].key;
  const sortColumn = columns.find((column) => column.key === sortKey);

  const search = query.trim().toLowerCase();
  const rows = students
    .filter((student) => student.name.toLowerCase().includes(search))
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name);
      if (!sortColumn) return sort.descending ? -byName : byName;
      const left = sortColumn.value(a);
      const right = sortColumn.value(b);
      // Students without a mark stay at the bottom either way.
      if (isMissing(left) || isMissing(right)) {
        return isMissing(left) - isMissing(right) || byName;
      }
      return (sort.descending ? right - left : left - right) || byName;
    });

  const isLong = !search && students.length > LONGEST_FULL_LIST;
  const isShort = isLong && !showAll;

  const toggleAll = () => {
    flushSync(() => onViewChange({ ...view, showAll: !showAll }));
    // Closing a long list would otherwise leave the page far below it.
    if (showAll) moreRef.current.scrollIntoView({ block: "center" });
  };

  const changeSort = (key) => {
    // Measured on screen, so a second click mid-move continues from there.
    previousTops.current = new Map(
      [...rowRefs.current]
        .filter(([, row]) => row.offsetParent)
        .map(([id, row]) => [id, row.getBoundingClientRect().top])
    );
    onViewChange({
      ...view,
      sort: {
        key,
        descending: key === sortKey ? !sort.descending : key !== "name",
      },
    });
  };

  // Let each row travel to its new place, so the eye can follow a student.
  useLayoutEffect(() => {
    const before = previousTops.current;
    previousTops.current = null;
    if (!before) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const moves = [];
    rowRefs.current.forEach((row, id) => {
      row.getAnimations().forEach((animation) => animation.cancel());
      if (row.offsetParent) moves.push([row, before.get(id)]);
    });
    moves
      .map(([row, top]) => [row, top - row.getBoundingClientRect().top])
      .forEach(([row, distance]) => {
        // It wasn't among the rows on show, so it has nowhere to travel from.
        if (Number.isNaN(distance)) {
          row.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 280,
            easing: "ease-out",
          });
          return;
        }
        if (!distance) return;
        row.animate(
          [{ transform: `translateY(${distance}px)` }, { transform: "none" }],
          { duration: 280, easing: "cubic-bezier(0.77, 0, 0.175, 1)" }
        );
      });
  }, [sort]);

  const headerCell = (key, label, className = "") => {
    const isSorted = key === sortKey;
    const direction = sort.descending ? "descending" : "ascending";
    return (
      <th
        key={key}
        scope="col"
        className={className}
        aria-sort={isSorted ? direction : undefined}
      >
        <button type="button" onClick={() => changeSort(key)}>
          {label}
          {isSorted && (
            <span aria-hidden="true"> {sort.descending ? "↓" : "↑"}</span>
          )}
        </button>
      </th>
    );
  };

  return (
    <section className="ui-card has-rows" aria-labelledby="xa-marks-title">
      <div className="ui-card-head">
        <h2 className="ui-heading" id="xa-marks-title">
          Student marks
        </h2>
        <SearchField
          className="xa-noprint"
          label="Filter this class"
          placeholder="Filter this class"
          value={query}
          onChange={(value) => onViewChange({ ...view, query: value })}
        />
      </div>
      <div
        className="ui-table-wrap"
        tabIndex={0}
        role="region"
        aria-labelledby="xa-marks-title"
      >
        <table
          className={`ui-table xa-marks ${subjects.length > 8 ? "is-wide" : ""}`}
          style={{ "--xa-min": `${218 + subjects.length * 80 + 174}px` }}
        >
          <thead>
            <tr>
              {headerCell("name", "Student", "xa-name")}
              {columns.map((column) =>
                headerCell(column.key, column.label, column.className)
              )}
            </tr>
          </thead>
          <tbody className={isShort ? "is-short" : undefined}>
            {rows.map((student, index) => (
              <tr
                key={student.id}
                className={
                  isLong && index >= FIRST_ROWS ? "is-extra" : undefined
                }
                ref={(node) => {
                  if (node) rowRefs.current.set(student.id, node);
                  else rowRefs.current.delete(student.id);
                }}
              >
                <th scope="row" className="xa-name">
                  <div className="ui-person">
                    <span className="xa-rank">{positions.get(student.id)}</span>
                    <Avatar name={student.name} photo={student.photo} />
                    <button
                      type="button"
                      className="ui-open"
                      data-student={student.id}
                      onClick={() => onOpen(student.id)}
                    >
                      {student.name}
                    </button>
                  </div>
                </th>
                {columns.map((column) => {
                  const value = column.value(student);
                  return (
                    <td
                      key={column.key}
                      className={column.className}
                      title={column.grade?.(student)}
                    >
                      {isMissing(value) ? (
                        <span className="xa-soft">{column.missing ?? "–"}</span>
                      ) : (
                        column.show(value)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isLong && (
        <button
          type="button"
          ref={moreRef}
          className="ui-button is-small xa-more xa-noprint"
          onClick={toggleAll}
        >
          {showAll
            ? `Show first ${FIRST_ROWS}`
            : `Show all ${students.length} students`}
        </button>
      )}
      {rows.length === 0 && (
        <p className="ui-empty" role="status">
          No student matches “{query.trim()}”.
        </p>
      )}
    </section>
  );
}

function StudentLevels({ subjects }) {
  const totals = SIDES.map((levels) =>
    Math.max(
      ...subjects.map((subject) =>
        levels.reduce((sum, level) => sum + countLevel(subject, level.code), 0)
      )
    )
  );
  // Both sides share one scale, with room kept for the labels above them.
  const least = (totals[0] + totals[1]) * 0.3;
  const widths = totals.map((total) => Math.max(total, least));

  return (
    <section
      className="ui-card xa-main"
      aria-labelledby="xa-levels-title"
      style={{ "--xa-left": `${widths[0]}fr`, "--xa-right": `${widths[1]}fr` }}
    >
      <div className="ui-card-head">
        <h2 className="ui-heading" id="xa-levels-title">
          Students at each level
        </h2>
        <div className="xc-key" aria-hidden="true">
          {LEVELS.map((level) => (
            <span key={level.code}>
              <i className={`ui-dot xa-${level.code}`} />
              {level.name}
            </span>
          ))}
        </div>
      </div>
      <ul>
        {subjects.map((subject) => (
          <li key={subject.id} className="xa-level-row">
            <span className="xa-level-name">{subject.name}</span>
            {SIDES.map((levels, side) => {
              const shown = levels
                .map((level) => ({
                  ...level,
                  students: countLevel(subject, level.code),
                }))
                .filter((level) => level.students > 0);
              const sum = shown.reduce(
                (total, level) => total + level.students,
                0
              );
              return (
                <div key={side} className="xa-level-side">
                  <div style={{ width: `${(sum / widths[side]) * 100}%` }}>
                    {shown.map((level) => (
                      <span
                        key={level.code}
                        className={`xa-${level.code}`}
                        style={{ flexGrow: level.students }}
                        role="img"
                        aria-label={`${level.name} ${level.students}`}
                      >
                        {level.students}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}

function LearningAreas({ subjects, hasPrevious }) {
  return (
    <section
      className="ui-card has-rows xa-side"
      aria-labelledby="xa-areas-title"
    >
      <h2 className="ui-heading" id="xa-areas-title">
        Marks by learning area
      </h2>
      <div className="ui-table-wrap">
        <table className="ui-table xa-areas">
          <thead>
            <tr>
              <th scope="col">Learning area</th>
              <th scope="col" className="is-number">
                Mean
              </th>
              {hasPrevious && (
                <th scope="col" className="is-number">
                  Dev
                </th>
              )}
              <th scope="col" className="is-number">
                Highest
              </th>
              <th scope="col" className="is-number">
                Lowest
              </th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((subject) => (
              <tr key={subject.id}>
                <th scope="row">{subject.name}</th>
                <td className="is-number xa-strong">
                  {oneDecimal(subject.average_percentage)}
                </td>
                {hasPrevious && (
                  <td className="is-number">
                    <Deviation
                      value={
                        isMissing(subject.previous_average_percentage)
                          ? null
                          : subject.average_percentage -
                            subject.previous_average_percentage
                      }
                    />
                  </td>
                )}
                <td className="is-number">
                  {mark(subject.highest_percentage)}
                </td>
                <td className="is-number">{mark(subject.lowest_percentage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ExamAnalytics() {
  const { user } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const [examinations, setExaminations] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsExamId, setAnalyticsExamId] = useState("");
  const [error, setError] = useState("");
  // Kept here so the sort and search survive a visit to a student's page.
  const [view, setView] = useState({
    sort: { key: "total", descending: true },
    query: "",
    showAll: false,
  });
  const pageRef = useRef(null);
  const lastStudent = useRef(null);

  // The exam and student live in the address, so Back works as expected.
  const exam =
    examinations?.find((item) => String(item.id) === params.get("exam")) ??
    examinations?.[0];
  const examinationId = exam ? String(exam.id) : "";
  const studentId = params.get("student");

  useEffect(() => {
    api
      .get("/examinations/")
      .then((response) => {
        setExaminations(
          user?.role === "TEACHER"
            ? response.data.filter((item) => item.released_at)
            : response.data
        );
      })
      .catch((requestError) => {
        setError(
          requestError.response?.data?.detail || "Couldn't load examinations."
        );
      });
  }, [user?.role]);

  useEffect(() => {
    if (!examinationId) return;
    let active = true;
    api
      .get("/examination-analytics/", {
        params: { examination: examinationId },
      })
      .then((response) => {
        if (active) {
          setAnalytics(response.data);
          setAnalyticsExamId(examinationId);
          setError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail ||
              "Couldn't load exam analytics."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [examinationId]);

  // While another exam loads, the last one stays on screen, dimmed.
  const isStale = analyticsExamId !== examinationId;
  const openStudent =
    studentId && !isStale
      ? analytics?.students.find((student) => String(student.id) === studentId)
      : null;
  const openStudentId = openStudent?.id;

  // Coming back from a student returns to their row.
  useEffect(() => {
    if (openStudentId) {
      lastStudent.current = openStudentId;
    } else if (lastStudent.current && !studentId) {
      pageRef.current
        ?.querySelector(`[data-student="${lastStudent.current}"]`)
        ?.focus();
      lastStudent.current = null;
    }
  }, [openStudentId, studentId]);

  const { ranked, positions } = useMemo(
    () => rankStudents(analytics?.students ?? []),
    [analytics]
  );

  const labelOf = (item) =>
    [examName(item.title, item.term_label), item.class_name]
      .filter(Boolean)
      .join(", ");
  const pickExam = (id) => {
    setError("");
    setView((current) => ({ ...current, query: "" }));
    setParams({ exam: String(id) });
  };
  const showStudent = (id) =>
    setParams({ exam: examinationId, student: String(id) });

  // Marks can only be missing after release if the student didn't sit the paper.
  const missing = exam?.released_at ? "Absent" : "–";

  if (openStudent && !error) {
    return (
      <div className="ui-page xa-page">
        <ExamStudentReport
          key={`${examinationId}-${openStudent.id}`}
          student={openStudent}
          analytics={analytics}
          examId={examinationId}
          examLabel={examName(exam.title, exam.term_label)}
          position={{
            rank: positions.get(openStudent.id),
            outOf: ranked.length,
          }}
          missing={missing}
          onBack={() => setParams({ exam: examinationId })}
        />
      </div>
    );
  }

  let content = null;
  if (!error) {
    if (examinations?.length === 0) {
      content = (
        <section className="ui-message">
          <h2>
            {user?.role === "TEACHER"
              ? "No results have been released"
              : "No examinations yet"}
          </h2>
        </section>
      );
    } else if (!analytics || (studentId && isStale)) {
      content = (
        <PageSkeleton
          label="Loading exam analytics"
          hasTitle={false}
          cards={[[124, 124, 124], 320, 480]}
        />
      );
    } else if (analytics.subjects.length === 0) {
      const other = examinations
        .slice(examinations.indexOf(exam) + 1)
        .find((item) => item.released_at);
      content = (
        <section className={`ui-message ${isStale ? "is-stale" : ""}`}>
          <h2>No marks entered for this exam</h2>
          {other && (
            <button
              type="button"
              className="ui-button"
              onClick={() => pickExam(other.id)}
            >
              Show {labelOf(other)}
            </button>
          )}
        </section>
      );
    } else {
      const { students, subjects } = analytics;
      const hasPrevious = students.some(
        (student) => !isMissing(student.deviation)
      );
      const hasLevels = subjects.some(
        (subject) => subject.grade_distribution.length
      );
      const best = byAverage(subjects);
      content = (
        <div
          className={`ui-stack ui-enter ${isStale ? "is-stale" : ""}`}
          aria-busy={isStale}
        >
          <TopStudents
            ranked={ranked}
            positions={positions}
            onOpen={showStudent}
          />
          {subjects.length > 1 && (
            <ExamLineChart
              title="Class average by learning area"
              items={subjects.map((subject) => ({
                key: subject.id,
                label: subject.name,
                value: subject.average_percentage,
                previous: subject.previous_average_percentage,
              }))}
            />
          )}
          <StudentMarks
            students={students}
            subjects={subjects}
            positions={positions}
            hasPrevious={hasPrevious}
            missing={missing}
            view={view}
            onViewChange={setView}
            onOpen={showStudent}
          />
          <div className="ui-row xa-lower">
            {hasLevels && <StudentLevels subjects={best} />}
            <LearningAreas subjects={best} hasPrevious={hasPrevious} />
          </div>
        </div>
      );
    }
  }

  return (
    <div className="ui-page xa-page" ref={pageRef}>
      <header className="ui-header">
        <h1 className="ui-title">Exam analytics</h1>
        {examinations?.length > 0 && (
          <div className="ui-actions">
            <CustomDropdown
              className="xa-picker"
              label="Exam"
              value={examinationId}
              options={examinations.map((item) => ({
                value: String(item.id),
                label: labelOf(item),
              }))}
              onChange={pickExam}
            />
            <button
              type="button"
              className="ui-button xa-noprint"
              onClick={() => window.print()}
            >
              Print
            </button>
          </div>
        )}
      </header>

      {error && (
        <p className="ui-notice is-error" role="alert">
          {error}
        </p>
      )}
      {content}
    </div>
  );
}

export default ExamAnalytics;
