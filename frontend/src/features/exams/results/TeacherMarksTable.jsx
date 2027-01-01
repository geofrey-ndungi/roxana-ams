import CustomDropdown from "../../../components/CustomDropdown";
import SearchField from "../../../components/SearchField";
import { formatMark } from "./examHelpers";

function TeacherMarksTable({
  subjects,
  result,
  subjectId,
  onSubjectChange,
  studentSearch,
  onStudentSearchChange,
}) {
  // null means nothing picked yet; "" means "All subjects".
  const activeSubjectId = String(subjectId ?? (subjects[0]?.subject || ""));
  const marks = result.marks.filter(
    (mark) =>
      (!activeSubjectId || String(mark.subject) === activeSubjectId) &&
      mark.student_name
        .toLowerCase()
        .includes(studentSearch.trim().toLowerCase())
  );

  return (
    <section className="ui-card has-rows">
      <div className="ui-card-head">
        <h2 className="ui-heading">Marks</h2>
        <div className="ui-actions">
          <SearchField
            label="Search students"
            value={studentSearch}
            onChange={onStudentSearchChange}
          />
          {subjects.length > 0 && (
            <CustomDropdown
              isSmall
              fits
              label="Subject"
              value={activeSubjectId}
              onChange={onSubjectChange}
              options={[
                ...(subjects.length > 1 ? [{ value: "", label: "All subjects" }] : []),
                ...subjects.map((subject) => ({
                  value: String(subject.subject),
                  label: subject.subject_name,
                })),
              ]}
            />
          )}
        </div>
      </div>

      {marks.length === 0 ? (
        <p className="ui-empty" role="status">
          {studentSearch ? "No students found." : "No marks yet."}
        </p>
      ) : (
        <div className="ui-table-wrap">
          <table className="ui-table ex-results">
            <thead>
              <tr>
                <th scope="col">Student</th>
                {!activeSubjectId && <th scope="col">Subject</th>}
                <th scope="col" className="is-number">
                  Mark
                </th>
                <th scope="col" className="is-number">
                  Level
                </th>
                <th scope="col" className="is-number">
                  Points
                </th>
              </tr>
            </thead>
            <tbody>
              {marks.map((mark) => (
                <tr key={`${mark.enrollment}-${mark.subject}`}>
                  <th scope="row">{mark.student_name}</th>
                  {!activeSubjectId && <td>{mark.subject_name}</td>}
                  <td className="is-number ex-total">{formatMark(mark.score)}</td>
                  <td className="is-number">{mark.grade || "–"}</td>
                  <td className="is-number">{mark.points ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default TeacherMarksTable;
