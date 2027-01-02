import { useEffect, useMemo, useRef, useState } from "react";
import { ChartColumn } from "lucide-react";
import { flushSync } from "react-dom";
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useSearchParams,
} from "react-router-dom";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import SearchField from "../../components/SearchField";
import {
  examName,
  examOptionsOf,
  isMissing,
  levelGroup,
  mark,
  oneDecimal,
  rankedIn,
} from "./examAnalytics";
import ExamLineChart from "./ExamLineChart";
import ExamStudentReport, { StudentSkeleton } from "./ExamStudentReport";
import { LevelBar, LevelNames } from "./LevelBar";
import useMovingRows from "./useMovingRows";
import "./ExamAnalytics.css";

// Long classes open with the first rows only. Sorting, the filter and printing
// still cover everyone.
const FIRST_ROWS = 10;
const LONGEST_FULL_LIST = 15;

// Grades 7-9 split each level in two (EE1, EE2...), so levels are matched on
// their first two letters.
const countLevels = (subject) => {
  const counts = {};
  subject.grade_distribution.forEach(({ grade, students }) => {
    const level = levelGroup(grade);
    counts[level] = (counts[level] ?? 0) + students;
  });
  return counts;
};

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

function TopStudents({ ranked, positions, where, onOpen }) {
  const { t } = useTranslation();
  return (
    <section className="ex-top" aria-labelledby="ex-top-title">
      <h2 id="ex-top-title">{t("analytics.topStudents", { where })}</h2>
      <ol>
        {ranked.slice(0, 3).map((student) => (
          <li key={student.id}>
            <Avatar name={student.name} photo={student.photo} />
            <div>
              <button
                type="button"
                className="ui-open"
                onClick={() => onOpen(student.id)}
              >
                {student.name}
              </button>
              <p>
                {t(`analytics.places.${positions.get(student.id)}`)}
                {!isMissing(student.points) &&
                  `, ${t("analytics.pointCount", { count: student.points })}`}
              </p>
            </div>
            <b>{mark(student.total)}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}

function StudentMarks({
  className,
  students,
  subjects,
  positions,
  hasPrevious,
  missing,
  view,
  onViewChange,
  onOpen,
}) {
  const { t } = useTranslation();
  const { sort, query, showAll } = view;
  const moreRef = useRef(null);
  const { rowRef, rememberRows } = useMovingRows(sort);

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
            label: t("analytics.total"),
            value: (student) => student.total,
            show: mark,
            className: "xa-soft",
          },
          {
            key: "mean",
            label: t("analytics.mean"),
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
            label: t("analytics.dev"),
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
    rememberRows();
    onViewChange({
      ...view,
      sort: {
        key,
        descending: key === sortKey ? !sort.descending : key !== "name",
      },
    });
  };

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
    <section aria-labelledby="xa-marks-title">
      <div className="ex-head">
        <h2 id="xa-marks-title">{t("analytics.studentMarks")}</h2>
        <SearchField
          className="xa-noprint"
          label={t("home.findStudent")}
          placeholder={
            className
              ? t("common.searchIn", { name: className })
              : t("common.search")
          }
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
          style={{ "--xa-min": `${272 + subjects.length * 80 + 194}px` }}
        >
          <thead>
            <tr>
              {headerCell("name", t("common.student"), "xa-name")}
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
                ref={rowRef(student.id)}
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
          className="ui-link ex-more xa-noprint"
          onClick={toggleAll}
        >
          {showAll
            ? t("analytics.showFirst", { count: FIRST_ROWS })
            : t("common.showAll", { count: students.length })}
        </button>
      )}
      {rows.length === 0 && (
        <p className="ui-soft ex-empty" role="status">
          {t("search.none")}
        </p>
      )}
    </section>
  );
}

function LearningAreas({ subjects, hasPrevious, hasLevels }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="ex-areas-title">
      <div className="ex-head">
        <h2 id="ex-areas-title">{t("exams.learningAreas")}</h2>
      </div>
      <div
        className="ui-table-wrap"
        tabIndex={0}
        role="region"
        aria-labelledby="ex-areas-title"
      >
        <table className={`ui-table ex-areas ${hasLevels ? "has-levels" : ""}`}>
          <thead>
            <tr>
              <th scope="col">{t("exams.learningArea")}</th>
              <th scope="col">{t("analytics.mean")}</th>
              {hasPrevious && <th scope="col">{t("analytics.dev")}</th>}
              <th scope="col">{t("analytics.highest")}</th>
              <th scope="col">{t("analytics.lowest")}</th>
              {hasLevels && (
                <th scope="col">
                  <LevelNames />
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {subjects.map((subject) => (
              <tr key={subject.id}>
                <th scope="row">{subject.name}</th>
                <td className="xa-strong">{oneDecimal(subject.average_percentage)}</td>
                {hasPrevious && (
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
                )}
                <td>{mark(subject.highest_percentage)}</td>
                <td>{mark(subject.lowest_percentage)}</td>
                {hasLevels && (
                  <td>
                    <LevelBar counts={countLevels(subject)} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Skeleton() {
  const { t } = useTranslation();
  const bone = (width, height, margin = 0) => (
    <span className="ui-bone" style={{ width, height, margin }} />
  );
  const rows = (widths) =>
    widths.map((width) => (
      <span key={width}>{bone(`${width}%`, 12, "0 0 30px")}</span>
    ));
  return (
    <div role="status" aria-label={t("analytics.loading")}>
      <div className="ex-row">
        <div className="ex-bones">
          {bone(220, 16)}
          {bone("100%", 184, "20px 0 0")}
        </div>
        <div className="ex-bones ex-top">
          {bone(100, 16, "0 0 28px")}
          {rows([86, 72, 80])}
        </div>
      </div>
      <div className="ex-bones">
        {bone(120, 16, "0 0 28px")}
        {rows([92, 84, 96, 78, 88])}
      </div>
    </div>
  );
}

// backLink: the admin opens this page for one class, from the one of the whole school
function ExamAnalytics({ backLink }) {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [examinations, setExaminations] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsExamId, setAnalyticsExamId] = useState("");
  const [error, setError] = useState("");
  const [asked, setAsked] = useState(0); // goes up to load it again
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
          requestError.response?.data?.detail || i18next.t("analytics.failed"),
        );
      });
  }, [user?.role, asked]);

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
              i18next.t("analytics.failed"),
          );
        }
      });
    return () => {
      active = false;
    };
  }, [examinationId, asked]);

  // While another exam loads, the last one stays on screen, dimmed.
  const isStale = analyticsExamId !== examinationId;
  const openStudent = studentId && analytics?.subjects.length
    ? analytics.students.find((student) => String(student.id) === studentId)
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
  const missing = exam?.released_at ? t("exams.absent") : "–";

  if (openStudent && !error) {
    // In the order of their positions, then the ones without marks
    const inOrder = [
      ...ranked,
      ...analytics.students.filter((student) => isMissing(student.total)),
    ];
    const index = inOrder.indexOf(openStudent);
    // The student and exam change in place, so one step back leaves the student.
    const change = (changes) =>
      setParams(
        { exam: examinationId, student: studentId, ...changes },
        { replace: true, state }
      );
    // The admin can also open a student from the page of the whole school
    const isFromSchool = Boolean(backLink && state?.fromList);
    return (
      <ExamStudentReport
        student={openStudent}
        analytics={analytics}
        exam={exam}
        shownExamId={analyticsExamId}
        examinations={examinations}
        position={{
          rank: positions.get(openStudent.id),
          outOf: ranked.length,
        }}
        previous={inOrder[index - 1]}
        next={inOrder[index + 1]}
        missing={missing}
        backLabel={
          backLink && !isFromSchool
            ? analytics.class_name
            : t("search.examAnalytics")
        }
        onExamChange={(id) => change({ exam: String(id) })}
        onStudentChange={(id) => change({ student: String(id) })}
        onBack={() => (isFromSchool ? navigate(-1) : setParams({ exam: examinationId }))}
      />
    );
  }

  if (studentId && !error && (!analytics || isStale) && examinations?.length !== 0) {
    return <StudentSkeleton />;
  }

  let content;
  if (error) {
    content = (
      <section className="ui-message ex-message" role="alert">
        <h2>{error}</h2>
        <button
          type="button"
          className="ui-button is-small"
          onClick={() => {
            setError("");
            setAsked(asked + 1);
          }}
        >
          {t("common.tryAgain")}
        </button>
      </section>
    );
  } else if (examinations?.length === 0) {
    content = (
      <section className="ui-message ex-message">
        <ChartColumn size={56} strokeWidth={1.1} aria-hidden="true" />
        <h2>
          {user?.role === "TEACHER"
            ? t("analytics.noneReleased")
            : t("analytics.noExams")}
        </h2>
      </section>
    );
  } else if (!analytics) {
    content = <Skeleton />;
  } else if (analytics.subjects.length === 0) {
    const other = examinations
      .slice(examinations.indexOf(exam) + 1)
      .find((item) => item.released_at);
    content = (
      <section className={`ui-message ex-message ${isStale ? "is-stale" : ""}`}>
        <ChartColumn size={56} strokeWidth={1.1} aria-hidden="true" />
        <h2>{t("exams.noMarks")}</h2>
        {other && (
          <button
            type="button"
            className="ui-button is-small"
            onClick={() => pickExam(other.id)}
          >
            {t("analytics.showOther", { name: labelOf(other) })}
          </button>
        )}
      </section>
    );
  } else {
    const { students, subjects } = analytics;
    const hasPrevious = students.some(
      (student) => !isMissing(student.deviation)
    );
    content = (
      <div
        className={`ex-content ${isStale ? "is-stale" : ""}`}
        aria-busy={isStale}
      >
        <div className="ex-row">
          {subjects.length > 1 && (
            <ExamLineChart
              title={t("analytics.classAverageByArea")}
              items={subjects.map((subject) => ({
                key: subject.id,
                label: subject.name,
                value: subject.average_percentage,
                previous: subject.previous_average_percentage,
              }))}
            />
          )}
          <TopStudents
            ranked={ranked}
            positions={positions}
            where={rankedIn(analytics)}
            onOpen={showStudent}
          />
        </div>
        <LearningAreas
          subjects={byAverage(subjects)}
          hasPrevious={hasPrevious}
          hasLevels={subjects.some(
            (subject) => subject.grade_distribution.length
          )}
        />
        <StudentMarks
          className={analytics.class_name}
          students={students}
          subjects={subjects}
          positions={positions}
          hasPrevious={hasPrevious}
          missing={missing}
          view={view}
          onViewChange={setView}
          onOpen={showStudent}
        />
      </div>
    );
  }

  return (
    <div key="class" className="ui-panes xa-page ex-page" ref={pageRef}>
      <header className="ex-title">
        <div>
          {backLink}
          <h1>{backLink ? exam?.class_name : t("search.examAnalytics")}</h1>
        </div>
        {examinations?.length > 0 && (
          <div>
            <span className="ui-soft xa-noprint" aria-hidden="true">
              {t("exams.exam")}
            </span>
            <CustomDropdown
              isSmall
              fits
              className="ex-picker"
              label={t("exams.exam")}
              value={examinationId}
              search={t("exams.searchExams")}
              options={examOptionsOf(examinations)}
              onChange={pickExam}
            />
            <button
              type="button"
              className="ui-button is-beside-new xa-noprint"
              onClick={() => window.print()}
            >
              {t("common.print")}
            </button>
          </div>
        )}
      </header>
      {content}
    </div>
  );
}

export default ExamAnalytics;
