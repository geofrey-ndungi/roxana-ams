import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ArrowDown } from "lucide-react";
import api from "../api/axios";
import CustomDropdown from "../components/CustomDropdown";
import { StudentAvatar } from "../components/StudentCard";
import LearningAreaChart from "./LearningAreaChart";
import "./Examinations.css";
import "./ExamAnalytics.css";

// Grades 7-9 split each level in two (EE1, EE2...), so levels are matched on
// their first two letters.
const LEVELS = [
  { code: "EE", name: "Exceeding" },
  { code: "ME", name: "Meeting" },
  { code: "AE", name: "Approaching" },
  { code: "BE", name: "Below" },
];

const oneDecimal = (value) => Number(value).toFixed(1);
// 78 stays "78", 78.25 becomes "78.3"
const mark = (value) => String(Math.round(value * 10) / 10);
const isMissing = (value) => value === null || value === undefined;

const mean = (values) => {
  const known = values.filter((value) => !isMissing(value));
  return known.length
    ? known.reduce((sum, value) => sum + value, 0) / known.length
    : null;
};

function levelsOf(subject) {
  return LEVELS.map((level) => {
    const parts = subject.grade_distribution.filter((item) =>
      item.grade.startsWith(level.code)
    );
    return {
      ...level,
      students: parts.reduce((sum, item) => sum + item.students, 0),
      detail: parts.map((item) => `${item.grade}: ${item.students}`).join(", "),
    };
  });
}

function Deviation({ value }) {
  if (isMissing(value)) return <span className="xa-none">–</span>;
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return "0.0";
  return (
    <span className={rounded > 0 ? "xa-up" : "xa-down"}>
      {rounded > 0 ? "+" : "−"}
      {oneDecimal(Math.abs(rounded))}
    </span>
  );
}

function TopStudents({ students }) {
  const top = students
    .filter((student) => !isMissing(student.total))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, 3);

  return (
    <section className="xa-panel xa-top" aria-labelledby="xa-top-title">
      <div className="xa-panel-head">
        <h2 id="xa-top-title">Top students</h2>
      </div>
      <ol>
        {top.map((student, index) => (
          <li key={student.id}>
            <span className="xa-portrait">
              <StudentAvatar name={student.name} photo={student.photo} size="large" />
              <span className="xa-place">{index + 1}</span>
            </span>
            <span className="xa-top-name">
              {student.name}
              <small>{mark(student.total)} marks</small>
            </span>
            {!isMissing(student.points) && (
              <span className="xa-top-score">
                <b>{student.points}</b>
                {student.points === 1 ? "point" : "points"}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function StudentMarks({ students, subjects, activeLevel, legend }) {
  const hasLevels = subjects.some((subject) => subject.grade_distribution.length);
  const [sort, setSort] = useState({ key: "mean", descending: true });
  const rowRefs = useRef(new Map());
  const previousTops = useRef(null);

  // With one learning area the total and mean would only repeat the mark.
  const columns = [
    ...subjects.map((subject) => ({
      key: `subject-${subject.id}`,
      label: subject.name,
      value: (student) => student.marks[subject.id],
      grade: (student) => student.grades[subject.id],
      average: subject.average_percentage,
    })),
    ...(subjects.length > 1
      ? [
          {
            key: "total",
            label: "Total",
            value: (student) => student.total,
            className: "xa-col-total",
          },
          {
            key: "mean",
            label: "Mean",
            value: (student) => student.mean,
            className: "xa-col-mean",
            fixed: true,
          },
        ]
      : []),
    {
      key: "deviation",
      label: "Dev",
      value: (student) => student.deviation,
      className: "xa-col-dev",
    },
  ];
  const sortKey =
    sort.key === "name" || columns.some((column) => column.key === sort.key)
      ? sort.key
      : columns[0].key;
  const sortColumn = columns.find((column) => column.key === sortKey);

  const rows = [...students].sort((a, b) => {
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

  const changeSort = (key) => {
    // Measured on screen, so a second click mid-move continues from there.
    previousTops.current = new Map(
      [...rowRefs.current].map(([id, row]) => [id, row.getBoundingClientRect().top])
    );
    setSort({
      key,
      descending: key === sortKey ? !sort.descending : key !== "name",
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
      moves.push([row, before.get(id)]);
    });
    moves
      .map(([row, top]) => [row, top - row.getBoundingClientRect().top])
      .forEach(([row, distance]) => {
        if (!distance) return;
        row.animate(
          [{ transform: `translateY(${distance}px)` }, { transform: "none" }],
          { duration: 280, easing: "cubic-bezier(0.77, 0, 0.175, 1)" }
        );
      });
  }, [sort]);

  const headerCell = (key, label, className = "") => {
    const isSorted = key === sortKey;
    return (
      <th
        key={key}
        scope="col"
        className={`${className} ${isSorted ? "is-sorted" : ""}`}
        aria-sort={
          isSorted ? (sort.descending ? "descending" : "ascending") : undefined
        }
      >
        <button type="button" onClick={() => changeSort(key)}>
          <span>{label}</span>
          <ArrowDown
            size={13}
            strokeWidth={2.25}
            aria-hidden="true"
            className={isSorted && !sort.descending ? "is-ascending" : ""}
          />
        </button>
      </th>
    );
  };

  const cell = (column, student) => {
    const value = column.value(student);
    if (column.key === "deviation") return <Deviation value={value} />;
    if (isMissing(value)) return <span className="xa-none">–</span>;
    const grade = column.grade?.(student);
    if (grade) {
      const level = grade.slice(0, 2);
      return (
        <span
          className={`xa-mark is-${level} ${activeLevel === level ? "is-active" : ""}`}
          title={grade}
        >
          {mark(value)}
        </span>
      );
    }
    return column.fixed ? oneDecimal(value) : mark(value);
  };

  return (
    <section className="xa-panel xa-marks" aria-labelledby="xa-marks-title">
      <div className="xa-panel-head">
        <h2 id="xa-marks-title">Student marks</h2>
        {hasLevels && legend}
      </div>
      <div className="xa-scroll" tabIndex={0} role="region" aria-labelledby="xa-marks-title">
        <table>
          <thead>
            <tr>
              {headerCell("name", "Student", "xa-name")}
              {columns.map((column) =>
                headerCell(column.key, column.label, column.className)
              )}
            </tr>
          </thead>
          <tbody data-active={activeLevel ?? undefined}>
            {rows.map((student) => (
              <tr
                key={student.id}
                ref={(node) => {
                  if (node) rowRefs.current.set(student.id, node);
                  else rowRefs.current.delete(student.id);
                }}
              >
                <th scope="row" className="xa-name">
                  <span className="xa-person">
                    <StudentAvatar name={student.name} photo={student.photo} />
                    {student.name}
                  </span>
                </th>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`${column.className ?? ""} ${
                      column.key === sortKey ? "is-sorted" : ""
                    }`}
                  >
                    {cell(column, student)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="xa-name">
                Class mean
              </th>
              {columns.map((column) => {
                const average = column.average ?? mean(students.map(column.value));
                return (
                  <td key={column.key} className={column.className}>
                    {column.key === "deviation" ? (
                      <Deviation value={average} />
                    ) : (
                      oneDecimal(average)
                    )}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function LevelLegend({ activeLevel, pinnedLevel, onPin, onHover }) {
  return (
    <div className="xa-legend" role="group" aria-label="Highlight a level">
      {LEVELS.map((level) => (
        <button
          key={level.code}
          type="button"
          className={activeLevel === level.code ? "is-active" : ""}
          aria-pressed={pinnedLevel === level.code}
          onClick={() => onPin(pinnedLevel === level.code ? null : level.code)}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") onHover(level.code);
          }}
          onPointerLeave={() => onHover(null)}
        >
          <i className={`xa-${level.code}`} />
          {level.name}
        </button>
      ))}
    </div>
  );
}

function LearningAreas({ subjects, activeLevel, legend }) {
  const hasLevels = subjects.some((subject) => subject.grade_distribution.length);
  const rows = [...subjects].sort(
    (a, b) => b.average_percentage - a.average_percentage
  );

  return (
    <section className="xa-panel xa-areas" aria-labelledby="xa-areas-title">
      <div className="xa-panel-head">
        <h2 id="xa-areas-title">Learning areas</h2>
        {hasLevels && legend}
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col" className="xa-name">Learning area</th>
            <th scope="col">Mean</th>
            <th scope="col">Dev</th>
            <th scope="col">Highest</th>
            <th scope="col">Lowest</th>
            {hasLevels && <th scope="col" className="xa-levels-cell">Students per level</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((subject) => {
            const levels = levelsOf(subject).filter((level) => level.students > 0);
            return (
              <tr key={subject.id}>
                <th scope="row" className="xa-name">{subject.name}</th>
                <td className="xa-strong">{oneDecimal(subject.average_percentage)}</td>
                <td>
                  <Deviation
                    value={
                      isMissing(subject.previous_average_percentage)
                        ? null
                        : subject.average_percentage -
                          subject.previous_average_percentage
                    }
                  />
                </td>
                <td>{mark(subject.highest_percentage)}</td>
                <td>{mark(subject.lowest_percentage)}</td>
                {hasLevels && (
                  <td className="xa-levels-cell">
                    <div className="xa-levels" data-active={activeLevel ?? undefined}>
                      {levels.map((level) => (
                        <span
                          key={level.code}
                          className={`xa-level xa-${level.code} ${
                            activeLevel === level.code ? "is-active" : ""
                          }`}
                          style={{ flexGrow: level.students }}
                          title={`${level.name} (${level.detail})`}
                          role="img"
                          aria-label={`${level.name} ${level.students}`}
                        >
                          {level.students}
                        </span>
                      ))}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Skeleton() {
  return (
    <div className="xa-skeleton" role="status" aria-label="Loading exam analytics">
      <div />
      <div />
      <div />
    </div>
  );
}

function ExamAnalytics() {
  const { user } = useOutletContext();
  const [examinations, setExaminations] = useState(null);
  const [examinationId, setExaminationId] = useState("");
  const [analytics, setAnalytics] = useState(null);
  const [analyticsExamId, setAnalyticsExamId] = useState("");
  const [error, setError] = useState("");
  const [pinnedLevel, setPinnedLevel] = useState(null);
  const [hoveredLevel, setHoveredLevel] = useState(null);
  const activeLevel = hoveredLevel ?? pinnedLevel;

  useEffect(() => {
    api
      .get("/examinations/")
      .then((response) => {
        const available =
          user?.role === "TEACHER"
            ? response.data.filter((exam) => exam.released_at)
            : response.data;
        setExaminations(available);
        setExaminationId(String(available[0]?.id || ""));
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
          setAnalyticsExamId(String(examinationId));
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail || "Couldn't load exam analytics."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [examinationId]);

  // While another exam loads, the last one stays on screen, dimmed.
  const isStale = analyticsExamId !== String(examinationId);
  const examOptions = (examinations ?? []).map((exam) => ({
    value: String(exam.id),
    label: [exam.title, exam.class_name, exam.term_label]
      .filter(Boolean)
      .join(" · "),
  }));

  const legend = (
    <LevelLegend
      activeLevel={activeLevel}
      pinnedLevel={pinnedLevel}
      onPin={setPinnedLevel}
      onHover={setHoveredLevel}
    />
  );

  let content = null;
  if (!error) {
    if (examinations?.length === 0) {
      content = (
        <section className="ex-empty">
          <h2>No examination analytics yet</h2>
          <p>
            {user?.role === "TEACHER"
              ? "Analytics are available after results have been released."
              : "Create an examination to see class and subject performance."}
          </p>
        </section>
      );
    } else if (!analytics) {
      content = <Skeleton />;
    } else {
      content = (
        <div
          className={`xa-content ${isStale ? "is-stale" : ""}`}
          aria-busy={isStale}
        >
          {analytics.subjects.length > 0 ? (
            <>
              <div
                className={`xa-overview ${
                  analytics.subjects.length > 1 ? "" : "is-single"
                }`}
              >
                <TopStudents students={analytics.students} />
                {analytics.subjects.length > 1 && (
                  <LearningAreaChart subjects={analytics.subjects} />
                )}
              </div>
              <StudentMarks
                students={analytics.students}
                subjects={analytics.subjects}
                activeLevel={activeLevel}
                legend={legend}
              />
              <LearningAreas
                subjects={analytics.subjects}
                activeLevel={activeLevel}
                legend={legend}
              />
            </>
          ) : (
            <section className="ex-empty">
              <p>No marks have been recorded for this examination.</p>
            </section>
          )}
        </div>
      );
    }
  }

  return (
    <div className="ex-page xa-page">
      <header className="ex-header">
        <h1>Exam analytics</h1>
        {examOptions.length > 0 && (
          <CustomDropdown
            className="xa-picker"
            label="Choose examination"
            value={examinationId}
            options={examOptions}
            onChange={(value) => {
              setExaminationId(String(value));
              setError("");
            }}
          />
        )}
      </header>

      {error && (
        <div className="ex-alert ex-alert-error" role="alert">
          {error}
        </div>
      )}
      {content}
    </div>
  );
}

export default ExamAnalytics;
