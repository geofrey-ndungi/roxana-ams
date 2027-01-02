import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/Avatar";
import SearchField from "../../../components/SearchField";
import { average, examName, isMissing, levelGroup, oneDecimal } from "../examAnalytics";
import useMovingRows from "../useMovingRows";
import { formatExamDate, formatMark, isExamComplete } from "./examHelpers";

// Long classes open with the first rows only
const FIRST_ROWS = 10;

// Everyone in the class with their marks, and anyone who sat the exam before
// moving to another class.
function collectStudents(roster, marks) {
  const students = new Map(
    roster.map((student) => [
      student.enrollment,
      {
        id: student.enrollment,
        studentId: student.student_id,
        name: student.student_name,
        photo: student.photo,
        marks: {},
      },
    ])
  );
  marks.forEach((mark) => {
    if (!students.has(mark.enrollment)) {
      students.set(mark.enrollment, {
        id: mark.enrollment,
        studentId: mark.student_id,
        name: mark.student_name,
        marks: {},
      });
    }
    students.get(mark.enrollment).marks[mark.subject] = mark;
  });
  return [...students.values()].map((student) => {
    const scores = Object.values(student.marks).map((mark) => Number(mark.score));
    return {
      ...student,
      total: scores.length ? scores.reduce((sum, score) => sum + score, 0) : null,
    };
  });
}

function MarksTable({ exam, students, search, onSearchChange }) {
  const { t } = useTranslation();
  const isComplete = isExamComplete(exam);
  const [sort, setSort] = useState(
    isComplete ? { key: "total", descending: true } : { key: "name", descending: false }
  );
  const [showAll, setShowAll] = useState(false);
  const { rowRef, rememberRows } = useMovingRows(sort);

  const outOf = exam.subjects.reduce(
    (sum, subject) => sum + Number(subject.max_score || 100),
    0
  );
  const columns = [
    // Totals can only be compared once every subject is in
    ...(isComplete
      ? [
          {
            key: "total",
            label: t("analytics.total"),
            note: t("results.outOf", { total: formatMark(outOf) }),
            value: (student) => student.total,
          },
        ]
      : []),
    ...exam.subjects.map((subject) => ({
      key: `subject-${subject.subject}`,
      label: subject.subject_name,
      note: subject.teacher_name,
      isWaiting: !subject.submitted,
      value: (student) => {
        const score = student.marks[subject.subject]?.score;
        return isMissing(score) ? null : Number(score);
      },
      isLow: (student) => {
        const grade = student.marks[subject.subject]?.grade;
        return Boolean(grade) && levelGroup(grade) === "BE";
      },
    })),
  ];
  const sortColumn = columns.find((column) => column.key === sort.key);

  const query = search.trim().toLowerCase();
  const found = students
    .filter((student) => student.name.toLowerCase().includes(query))
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name);
      if (!sortColumn) return sort.descending ? -byName : byName;
      const left = sortColumn.value(a);
      const right = sortColumn.value(b);
      // Students without a mark stay at the bottom either way
      if (isMissing(left) || isMissing(right)) {
        return isMissing(left) - isMissing(right) || byName;
      }
      return (sort.descending ? right - left : left - right) || byName;
    });
  const hasMore = !showAll && found.length > FIRST_ROWS;
  const rows = hasMore ? found.slice(0, FIRST_ROWS) : found;

  const changeSort = (key) => {
    rememberRows();
    setSort({
      key,
      descending: key === sort.key ? !sort.descending : key !== "name",
    });
  };

  const headerCell = ({ key, label, note, isWaiting }) => {
    const direction = sort.descending ? "descending" : "ascending";
    return (
      <th
        key={key}
        scope="col"
        aria-sort={key === sort.key ? direction : undefined}
      >
        <button type="button" onClick={() => changeSort(key)}>
          {label}
          {note && <span>{note}</span>}
          {isWaiting && <span className="is-waiting">{t("results.notSubmitted")}</span>}
        </button>
      </th>
    );
  };

  return (
    <>
      <div className="ui-card-head">
        <h2 className="ui-heading">{t("exams.marks")}</h2>
        <SearchField
          label={t("common.searchStudents")}
          value={search}
          onChange={onSearchChange}
        />
      </div>
      <div
        className="ui-table-wrap"
        tabIndex={0}
        role="region"
        aria-label={t("exams.marks")}
      >
        <table
          className="ui-table ex-marks"
          style={{ "--min": `${210 + columns.length * 92}px` }}
        >
          <thead>
            <tr>
              {headerCell({ key: "name", label: t("common.student") })}
              {columns.map(headerCell)}
            </tr>
          </thead>
          <tbody>
            {rows.map((student) => (
              <tr key={student.id} ref={rowRef(student.id)}>
                <th scope="row">
                  <Link className="ui-person" to={`/students/${student.studentId}`}>
                    <Avatar name={student.name} photo={student.photo} />
                    <span className="ui-open">{student.name}</span>
                  </Link>
                </th>
                {columns.map((column) => {
                  const value = column.value(student);
                  return (
                    <td
                      key={column.key}
                      className={
                        column.key === "total"
                          ? "is-total"
                          : column.isLow(student)
                            ? "is-low"
                            : undefined
                      }
                    >
                      {isMissing(value) ? "–" : formatMark(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {found.length > 0 && (
            <tfoot>
              <tr>
                <th scope="row">{t("analytics.classMean")}</th>
                {columns.map((column) => {
                  const mean = average(
                    students.map(column.value).filter((value) => !isMissing(value))
                  );
                  return (
                    <td key={column.key}>{isMissing(mean) ? "–" : oneDecimal(mean)}</td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {found.length === 0 && (
        <p className="ui-empty" role="status">
          {t("search.none")}
        </p>
      )}
      {hasMore && (
        <button
          type="button"
          className="ui-link ex-show-all"
          onClick={() => setShowAll(true)}
        >
          {t("common.showAll", { count: found.length })}
        </button>
      )}
    </>
  );
}

function AdminClassResults({
  exam,
  marks,
  roster,
  loading,
  busy,
  studentSearch,
  onStudentSearchChange,
  onBack,
  onRelease,
}) {
  const { t } = useTranslation();
  const isComplete = isExamComplete(exam);
  const students = collectStudents(roster, marks);
  const submitted = isComplete
    ? t("results.allSubmitted", { count: exam.subject_count })
    : t("results.someSubmitted", {
        done: exam.submitted_count,
        count: exam.subject_count,
      });

  let content;
  if (exam.subjects.length === 0) {
    content = <p className="ui-empty">{t("results.noSubjects")}</p>;
  } else if (loading) {
    content = (
      <div role="status" aria-label={t("results.loadingMarks")}>
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <span key={row} className="ui-bone ex-row-bone" />
        ))}
      </div>
    );
  } else if (students.length === 0) {
    content = <p className="ui-empty">{t("results.noStudentsYet")}</p>;
  } else {
    content = (
      <MarksTable
        exam={exam}
        students={students}
        search={studentSearch}
        onSearchChange={onStudentSearchChange}
      />
    );
  }

  return (
    <>
      <button type="button" className="ui-link ui-back" onClick={onBack}>
        <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        {examName(exam.title, exam.term_label)}
      </button>
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{exam.class_name}</h1>
          <p className="ui-sub">
            {t("common.studentCount", { count: exam.student_count })}
            {exam.subject_count > 0 && `, ${submitted}`}
          </p>
        </div>
        {exam.released_at ? (
          <p className="ui-sub">
            {t("results.releasedOn", { date: formatExamDate(exam.released_at, "long") })}
          </p>
        ) : (
          <button
            type="button"
            className="ui-button is-primary"
            disabled={!isComplete || busy}
            title={isComplete ? undefined : t("results.notAllSubmitted")}
            onClick={onRelease}
          >
            {t("results.release")}
          </button>
        )}
      </header>

      <section className="ui-card has-rows" aria-label={t("exams.marks")}>
        {content}
      </section>
    </>
  );
}

export default AdminClassResults;
