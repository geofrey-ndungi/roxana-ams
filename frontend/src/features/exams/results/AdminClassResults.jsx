import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { StudentAvatar } from "../../../components/StudentCard";
import searchIcon from "../../../assets/examinations/search.svg";
import AdminResultsBreadcrumb from "./AdminResultsBreadcrumb";
import ExamDropdown from "./ExamDropdown";
import RankingsTable from "./RankingsTable";
import {
  filterRankings,
  formatExamDate,
  formatMark,
  isExamComplete,
} from "./examHelpers";

function SubjectGrid({ subjects }) {
  return (
    <div className="ex-admin-subject-grid">
      {subjects.map((subject) => (
        <article key={subject.id}>
          <strong title={subject.subject_name}>{subject.subject_name}</strong>
          <span title={subject.teacher_name}>{subject.teacher_name}</span>
        </article>
      ))}
    </div>
  );
}

// Marks as enrollment -> subject -> mark, for quick lookups in the table.
const groupMarksByEnrollment = (marks) => {
  const grouped = new Map();
  marks.forEach((mark) => {
    const enrollment = String(mark.enrollment);
    if (!grouped.has(enrollment)) grouped.set(enrollment, new Map());
    grouped.get(enrollment).set(String(mark.subject), mark);
  });
  return grouped;
};

function AdminClassResults({
  exam,
  result,
  roster,
  rosterLoading,
  busy,
  studentSearch,
  onStudentSearchChange,
  mobileSubjectId,
  onMobileSubjectChange,
  showSubmitted,
  onToggleSubmitted,
  onNavigate,
  onRelease,
}) {
  const submittedPanelId = useId();
  const { subjects } = exam;
  const isComplete = isExamComplete(exam);
  const pendingSubjects = subjects.filter((subject) => !subject.submitted);
  const submittedSubjects = subjects.filter((subject) => subject.submitted);
  const maxTotal = subjects.reduce(
    (sum, subject) => sum + Number(subject.max_score || 100),
    0
  );
  const marksByEnrollment = groupMarksByEnrollment(result?.marks || []);
  const rankings = filterRankings(result?.rankings, subjects[0]?.subject);
  const activeMobileSubjectId =
    mobileSubjectId || String(subjects[0]?.subject || "");
  const activeMobileSubject = subjects.find(
    (subject) => String(subject.subject) === activeMobileSubjectId
  );
  const students = roster.filter((student) =>
    student.student_name
      .toLocaleLowerCase()
      .includes(studentSearch.trim().toLocaleLowerCase())
  );

  return (
    <>
      <AdminResultsBreadcrumb
        screen="class"
        selectedExam={exam}
        onNavigate={onNavigate}
      />
      <header className="ex-admin-detail-heading ex-admin-class-heading">
        <h1>{exam.class_name}</h1>
        <p>
          {exam.title} · {exam.term_label}{" "}
          <span aria-hidden="true">•</span>{" "}
          {exam.student_count} students
        </p>
      </header>

      <section className="ex-admin-release-card">
        <div>
          <h2>
            {exam.released_at
              ? "Results released"
              : isComplete
                ? `All ${exam.subject_count} subjects submitted`
                : `${exam.submitted_count} of ${exam.subject_count} subjects submitted`}
          </h2>
          <p>
            {exam.released_at
              ? `Results were released on ${formatExamDate(
                  exam.released_at
                )}.`
              : isComplete
                ? "All subject marks are in and ready to release."
                : pendingSubjects.length
                  ? `Results can be released once the other ${
                      pendingSubjects.length
                    } ${pendingSubjects.length === 1 ? "is" : "are"} in.`
                  : "No subject submissions are available for this class yet."}
          </p>
        </div>
        <button
          type="button"
          className="ex-button ex-release-button"
          disabled={
            Boolean(exam.released_at) ||
            !isComplete ||
            busy
          }
          onClick={onRelease}
        >
          {exam.released_at
            ? "Results released"
            : "Release results"}
        </button>
      </section>

      <section className="ex-admin-submissions-card">
        <div className="ex-admin-card-heading">
          <h2>Subject submissions</h2>
        </div>
        {subjects.length ? (
          <>
            <section className="ex-admin-submission-group">
              <h3 className="ex-admin-submission-group-heading">
                Pending ({pendingSubjects.length})
              </h3>
              <SubjectGrid subjects={pendingSubjects} />
            </section>
            <section className="ex-admin-submission-group ex-admin-submitted-group">
              <h3 className="ex-admin-submission-group-heading">
                <button
                  type="button"
                  className="ex-admin-submission-toggle"
                  aria-expanded={showSubmitted}
                  aria-controls={submittedPanelId}
                  disabled={!submittedSubjects.length}
                  onClick={onToggleSubmitted}
                >
                  <ChevronDown
                    aria-hidden="true"
                    className={
                      showSubmitted ? "is-expanded" : ""
                    }
                  />
                  <span>
                    Submitted ({submittedSubjects.length})
                  </span>
                </button>
              </h3>
              <div
                id={submittedPanelId}
                className={`ex-admin-submission-panel ${
                  showSubmitted ? "is-open" : ""
                }`}
                aria-hidden={!showSubmitted}
              >
                <div className="ex-admin-submission-panel-inner">
                  <SubjectGrid subjects={submittedSubjects} />
                </div>
              </div>
            </section>
          </>
        ) : (
          <p className="ex-admin-no-subjects">
            No subject assignments are available for this class.
          </p>
        )}
      </section>

      <section className="ex-admin-marks-card">
        <div className="ex-admin-marks-heading">
          <h2>Student marks</h2>
          <label className="ex-search ex-admin-student-search">
            <img src={searchIcon} alt="" />
            <span className="sr-only">Search students</span>
            <input
              type="search"
              placeholder="Search students"
              value={studentSearch}
              onChange={(event) => onStudentSearchChange(event.target.value)}
            />
          </label>
        </div>
        <label className="ex-admin-mobile-subject">
          <span className="sr-only">Choose subject</span>
          <ExamDropdown
            className="ex-admin-mobile-subject-dropdown"
            label="Choose subject"
            placeholder="No subjects"
            value={activeMobileSubjectId}
            options={subjects.map((subject) => ({
              value: String(subject.subject),
              label: `Subject: ${subject.subject_name}`,
            }))}
            onChange={onMobileSubjectChange}
          />
        </label>
        <div className="ex-admin-table-wrap">
          <table className="ex-admin-table ex-admin-marks-table">
            <thead>
              <tr>
                <th>Student</th>
                {subjects.map((subject) => (
                  <th key={subject.id} className="ex-admin-desktop-subject">
                    {subject.subject_name}
                  </th>
                ))}
                <th className="ex-admin-mobile-mark-heading">
                  Mark / {activeMobileSubject?.max_score || "100"}
                </th>
                {isComplete && (
                  <th className="ex-admin-total-heading">Total</th>
                )}
              </tr>
            </thead>
            <tbody>
              {rosterLoading ? (
                <tr>
                  <td colSpan={subjects.length + 2}>
                    Loading student marks…
                  </td>
                </tr>
              ) : students.map((student) => {
                const studentMarks =
                  marksByEnrollment.get(String(student.enrollment)) ||
                  new Map();
                const total = subjects.reduce(
                  (sum, subject) =>
                    sum + Number(studentMarks.get(String(subject.subject))?.score || 0),
                  0
                );
                return (
                  <tr key={student.enrollment}>
                    <td>
                      <div className="ex-admin-student-identity">
                        <StudentAvatar
                          name={student.student_name}
                          photo={student.photo}
                          size="small"
                        />
                        <span className="ex-admin-student-name">
                          {student.student_name}
                        </span>
                      </div>
                    </td>
                    {subjects.map((subject) => (
                      <td
                        key={subject.id}
                        className="ex-admin-desktop-subject"
                      >
                        {studentMarks.has(String(subject.subject))
                          ? formatMark(
                              studentMarks.get(String(subject.subject)).score
                            )
                          : "—"}
                      </td>
                    ))}
                    <td className="ex-admin-mobile-mark">
                      {studentMarks.has(activeMobileSubjectId)
                        ? formatMark(
                            studentMarks.get(activeMobileSubjectId).score
                          )
                        : "—"}
                    </td>
                    {isComplete && (
                      <td className="ex-admin-total">
                        {formatMark(total)}/{formatMark(maxTotal)}
                      </td>
                    )}
                  </tr>
                );
              })}
              {!rosterLoading && students.length === 0 && (
                <tr>
                  <td colSpan={subjects.length + 2}>
                    {studentSearch
                      ? "No students match your search."
                      : subjects.length
                        ? "No students are enrolled in this class."
                        : "No student marks are available."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="ex-admin-marks-note">
          {isComplete
            ? `All marks submitted · Totals are out of ${formatMark(maxTotal)}.`
            : "Not submitted · Totals appear when all subjects are submitted."}
        </p>
        <RankingsTable
          title="Rankings"
          rankings={rankings}
          tableClass="ex-admin-table"
          wrapClass="ex-admin-table-wrap"
        />
      </section>

      <div className="ex-admin-navigation-actions">
        <button
          type="button"
          className="ex-admin-pill-button"
          onClick={() => onNavigate("classes")}
        >
          Back to {exam.title}
        </button>
        <button
          type="button"
          className="ex-admin-pill-button ex-admin-pill-light"
          onClick={() => onNavigate("list")}
        >
          All exams
        </button>
      </div>
    </>
  );
}

export default AdminClassResults;
