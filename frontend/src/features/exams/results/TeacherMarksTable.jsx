import searchIcon from "../../../assets/examinations/search.svg";
import ExamDropdown from "./ExamDropdown";
import RankingsTable from "./RankingsTable";
import { filterRankings } from "./examHelpers";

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
  const rankings = filterRankings(result.rankings, activeSubjectId);

  return (
    <section className="ex-card ex-results-card">
      <div className="ex-results-toolbar">
        <div className="ex-results-title">
          <h2>Marks and grades</h2>
          <label className="ex-subject-filter">
            <span className="sr-only">Filter by subject</span>
            <ExamDropdown
              className="ex-select-control"
              label="Filter by subject"
              placeholder="No subjects"
              value={activeSubjectId}
              options={[
                ...(subjects.length > 1
                  ? [{ value: "", label: "All subjects" }]
                  : []),
                ...subjects.map((subject) => ({
                  value: String(subject.subject),
                  label: subject.subject_name,
                })),
              ]}
              onChange={onSubjectChange}
            />
          </label>
        </div>
        <label className="ex-search">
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

      <div className="ex-table-wrap">
        <table className="ex-table">
          <thead>
            <tr>
              <th>Student</th>
              {!activeSubjectId && <th>Subject</th>}
              <th>Score / 100</th>
              <th>Grade</th>
              <th>Points</th>
            </tr>
          </thead>
          <tbody>
            {marks.map((mark) => (
              <tr key={`${mark.enrollment}-${mark.subject}`}>
                <td>{mark.student_name}</td>
                {!activeSubjectId && <td>{mark.subject_name}</td>}
                <td>{mark.score}</td>
                <td>
                  <span
                    className={`ex-grade ${
                      mark.grade?.startsWith("EE") ? "ex-grade-high" : ""
                    }`}
                  >
                    {mark.grade}
                  </span>
                </td>
                <td>{mark.points}</td>
              </tr>
            ))}
            {marks.length === 0 && (
              <tr>
                <td colSpan={activeSubjectId ? 4 : 5}>
                  {studentSearch
                    ? "No students match your search."
                    : "No marks are available yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <RankingsTable
        title="Rankings available to you"
        rankings={rankings}
        tableClass="ex-table"
        wrapClass="ex-table-wrap"
      />
    </section>
  );
}

export default TeacherMarksTable;
