import Avatar from "../../../components/Avatar";
import Breadcrumbs from "../../../components/Breadcrumbs";
import SearchField from "../../../components/SearchField";
import { plural } from "../../../utils/format";
import { examName } from "../examAnalytics";
import Rankings from "./Rankings";
import { formatExamDate, formatMark, isExamComplete } from "./examHelpers";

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

function Subjects({ exam }) {
  // Whatever is still missing comes first.
  const subjects = [...exam.subjects].sort((a, b) => a.submitted - b.submitted);

  return (
    <section className="ui-card">
      <h2 className="ui-heading">
        Subjects
        <span>
          {exam.submitted_count} of {exam.subject_count} submitted
        </span>
      </h2>
      {subjects.length === 0 ? (
        <p className="ui-empty">This class has no subjects on its timetable yet.</p>
      ) : (
        <ul className="ex-subjects">
          {subjects.map((subject) => (
            <li key={subject.id}>
              <b>{subject.subject_name}</b>
              <span>{subject.teacher_name}</span>
              <span
                className={`ui-status ${subject.submitted ? "is-green" : "is-orange"}`}
              >
                {subject.submitted ? "Submitted" : "Not submitted"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AdminClassResults({
  exam,
  result,
  roster,
  rosterLoading,
  busy,
  studentSearch,
  onStudentSearchChange,
  onBackToList,
  onBackToExam,
  onRelease,
}) {
  const { subjects } = exam;
  const isComplete = isExamComplete(exam);
  const maxTotal = subjects.reduce(
    (sum, subject) => sum + Number(subject.max_score || 100),
    0
  );
  const marksByEnrollment = groupMarksByEnrollment(result?.marks || []);
  const students = roster.filter((student) =>
    student.student_name
      .toLocaleLowerCase()
      .includes(studentSearch.trim().toLocaleLowerCase())
  );

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Examination results", onClick: onBackToList },
          { label: exam.title, onClick: onBackToExam },
          { label: exam.class_name, current: true },
        ]}
      />
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{exam.class_name}</h1>
          <p className="ui-sub">
            {examName(exam.title, exam.term_label)},{" "}
            {plural(exam.student_count, "student")}
          </p>
        </div>
        {exam.released_at ? (
          <span className="ui-status is-green">
            Released {formatExamDate(exam.released_at)}
          </span>
        ) : (
          <button
            type="button"
            className="ui-button is-primary"
            disabled={!isComplete || busy}
            title={isComplete ? undefined : "Some subjects aren’t submitted yet"}
            onClick={onRelease}
          >
            Release results
          </button>
        )}
      </header>

      <div className="ui-stack">
        <Subjects exam={exam} />

        <section className="ui-card has-rows">
          <div className="ui-card-head">
            <h2 className="ui-heading">Student marks</h2>
            <SearchField
              label="Search students"
              value={studentSearch}
              onChange={onStudentSearchChange}
            />
          </div>
          {rosterLoading ? (
            <div role="status" aria-label="Loading student marks">
              {[0, 1, 2, 3, 4].map((row) => (
                <span key={row} className="ui-bone ex-row-bone" />
              ))}
            </div>
          ) : students.length === 0 ? (
            <p className="ui-empty" role="status">
              {studentSearch ? "No students found." : "No student marks yet."}
            </p>
          ) : (
            <div className="ui-table-wrap" tabIndex={0} role="region" aria-label="Student marks">
              <table
                className="ui-table ex-marks"
                style={{ "--min": `${300 + subjects.length * 92}px` }}
              >
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    {subjects.map((subject) => (
                      <th key={subject.id} scope="col">
                        {subject.subject_name}
                      </th>
                    ))}
                    {isComplete && <th scope="col">Total / {formatMark(maxTotal)}</th>}
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => {
                    const marks =
                      marksByEnrollment.get(String(student.enrollment)) || new Map();
                    const total = subjects.reduce(
                      (sum, subject) =>
                        sum + Number(marks.get(String(subject.subject))?.score || 0),
                      0
                    );
                    return (
                      <tr key={student.enrollment}>
                        <th scope="row">
                          <span className="ui-person">
                            <Avatar name={student.student_name} photo={student.photo} />
                            {student.student_name}
                          </span>
                        </th>
                        {subjects.map((subject) => (
                          <td key={subject.id}>
                            {marks.has(String(subject.subject))
                              ? formatMark(marks.get(String(subject.subject)).score)
                              : "–"}
                          </td>
                        ))}
                        {isComplete && <td className="ex-total">{formatMark(total)}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <Rankings rankings={result?.rankings || []} />
      </div>
    </>
  );
}

export default AdminClassResults;
