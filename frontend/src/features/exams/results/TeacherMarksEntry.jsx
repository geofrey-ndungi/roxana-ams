import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import api from "../../../api/axios";
import ExamDropdown from "./ExamDropdown";
import { errorMessage } from "./examHelpers";

const scoresByEnrollment = (students) =>
  Object.fromEntries(
    students.map((student) => [student.enrollment, student.score])
  );

function TeacherMarksEntry({
  exam,
  subjectId,
  onSubjectChange,
  busy,
  runAction,
  showNotice,
  onSubmitted,
  onError,
}) {
  const [roster, setRoster] = useState([]);
  const [rosterSubjectId, setRosterSubjectId] = useState("");
  const [scores, setScores] = useState({});

  useEffect(() => {
    if (!subjectId) return;

    let active = true;
    api
      .get(`/examination-subjects/${subjectId}/marks/`)
      .then((response) => {
        if (!active) return;
        setRoster(response.data.students);
        setRosterSubjectId(String(subjectId));
        setScores(scoresByEnrollment(response.data.students));
      })
      .catch((requestError) => {
        if (active) {
          onError(errorMessage(requestError, "Couldn't load the class marksheet."));
        }
      });
    return () => {
      active = false;
    };
  }, [subjectId, onError]);

  // Until the chosen subject's marksheet arrives, show nothing from the last one.
  const isRosterCurrent = rosterSubjectId === String(subjectId);
  const visibleRoster = isRosterCurrent ? roster : [];
  const visibleScores = isRosterCurrent ? scores : {};
  const assignment = exam.subjects.find(
    (subject) => String(subject.id) === String(subjectId)
  );

  const saveMarks = async () => {
    const marks = roster
      .filter((student) => String(scores[student.enrollment] ?? "").trim() !== "")
      .map((student) => ({
        enrollment: student.enrollment,
        score: scores[student.enrollment],
      }));
    await api.put(`/examination-subjects/${subjectId}/marks/`, { marks });
  };

  const handleSaveDraft = () =>
    runAction("Couldn't save the marks.", async () => {
      await saveMarks();
      showNotice("Draft marks saved.");
    });

  const handleSubmitMarks = () =>
    runAction("Couldn't submit these marks.", async () => {
      await saveMarks();
      await api.post(`/examination-subjects/${subjectId}/submit/`);
      showNotice("Marks submitted. They are now locked for this subject.");
      await onSubmitted();
      const response = await api.get(`/examination-subjects/${subjectId}/marks/`);
      setRoster(response.data.students);
      setScores(scoresByEnrollment(response.data.students));
    });

  return (
    <section className="ex-card ex-teacher-marks">
      <div className="ex-card-heading">
        <div>
          <h2>Enter subject marks</h2>
          <p>Submit a mark for every student when the subject is complete.</p>
        </div>
        <LockKeyhole size={19} />
      </div>
      <label className="ex-mark-subject-label">
        Subject
        <ExamDropdown
          className="ex-select-control"
          label="Subject"
          placeholder="Choose your subject"
          value={subjectId}
          options={exam.subjects.map((subject) => ({
            value: String(subject.id),
            label: `${subject.subject_name}${
              subject.submitted ? " · Submitted" : ""
            }`,
          }))}
          onChange={onSubjectChange}
        />
      </label>
      {assignment &&
        (assignment.submitted ? (
          <p className="ex-locked-note">
            <LockKeyhole size={16} /> Marks submitted; this subject is locked.
          </p>
        ) : (
          <>
            <div className="ex-table-wrap ex-mark-table">
              <table className="ex-table">
                <thead>
                  <tr><th>Student</th><th>Score / 100</th></tr>
                </thead>
                <tbody>
                  {visibleRoster.map((student) => (
                    <tr key={student.enrollment}>
                      <td>{student.student_name}</td>
                      <td>
                        <input
                          className="ex-score-input"
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={visibleScores[student.enrollment] ?? ""}
                          onChange={(event) =>
                            setScores((current) => ({
                              ...current,
                              [student.enrollment]: event.target.value,
                            }))
                          }
                          aria-label={`Mark for ${student.student_name}`}
                        />
                      </td>
                    </tr>
                  ))}
                  {visibleRoster.length === 0 && (
                    <tr><td colSpan="2">No students are enrolled in this class.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="ex-button-row">
              <button
                className="ex-button ex-button-light"
                onClick={handleSaveDraft}
                disabled={busy || !visibleRoster.length}
              >
                Save draft
              </button>
              <button
                className="ex-button ex-button-primary"
                onClick={handleSubmitMarks}
                disabled={busy || !visibleRoster.length}
              >
                Submit marks
              </button>
            </div>
          </>
        ))}
    </section>
  );
}

export default TeacherMarksEntry;
