import { useEffect, useState } from "react";
import api from "../../../api/axios";
import Avatar from "../../../components/Avatar";
import { errorMessage } from "./examHelpers";

const scoresByEnrollment = (students) =>
  Object.fromEntries(
    students.map(({ enrollment, score }) => [
      enrollment,
      // "49.00" is shown as "49"
      String(score ?? "").trim() ? String(Number(score)) : "",
    ])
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

  const isFilled = (student) =>
    String(visibleScores[student.enrollment] ?? "").trim() !== "";
  const filled = visibleRoster.filter(isFilled).length;

  return (
    <section className="ui-card has-rows">
      <div className="ui-card-head">
        <h2 className="ui-heading">
          Enter marks
          {visibleRoster.length > 0 && !assignment?.submitted && (
            <span>
              {filled} of {visibleRoster.length}
            </span>
          )}
        </h2>
        <select
          className="ui-field is-small"
          aria-label="Subject"
          value={subjectId}
          onChange={(event) => onSubjectChange(event.target.value)}
        >
          <option value="" disabled>
            Choose a subject
          </option>
          {exam.subjects.map((subject) => (
            <option key={subject.id} value={String(subject.id)}>
              {subject.subject_name}
              {subject.submitted ? ", submitted" : ""}
            </option>
          ))}
        </select>
      </div>

      {assignment?.submitted && (
        <p className="ex-submitted">
          <span className="ui-status is-green">
            {assignment.subject_name} is submitted and locked
          </span>
        </p>
      )}
      {assignment && !assignment.submitted && isRosterCurrent && (
        <>
          {visibleRoster.length === 0 ? (
            <p className="ui-empty">No students in this class yet.</p>
          ) : (
            <ul className="ui-list ex-entry">
              {visibleRoster.map((student) => (
                <li key={student.enrollment}>
                  <Avatar name={student.student_name} photo={student.photo} />
                  <label className="ui-list-line">
                    <span>{student.student_name}</span>
                    <input
                      className="ui-field"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="100"
                      step="0.01"
                      placeholder="–"
                      value={visibleScores[student.enrollment] ?? ""}
                      onChange={(event) =>
                        setScores((current) => ({
                          ...current,
                          [student.enrollment]: event.target.value,
                        }))
                      }
                      aria-label={`Mark for ${student.student_name}, out of 100`}
                    />
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="ui-actions ex-entry-actions">
            <button
              type="button"
              className="ui-button"
              onClick={handleSaveDraft}
              disabled={busy || !visibleRoster.length}
            >
              Save draft
            </button>
            <button
              type="button"
              className="ui-button is-primary"
              onClick={handleSubmitMarks}
              disabled={busy || !visibleRoster.length}
            >
              Submit marks
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export default TeacherMarksEntry;
