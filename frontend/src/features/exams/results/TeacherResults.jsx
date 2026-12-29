import { useState } from "react";
import ExamDropdown from "./ExamDropdown";
import TeacherMarksEntry from "./TeacherMarksEntry";
import TeacherMarksTable from "./TeacherMarksTable";
import useExamAction from "./useExamAction";
import useExaminations from "./useExaminations";
import useExamResult from "./useExamResult";

function TeacherResults() {
  const {
    examinations,
    loading,
    selectedId,
    setSelectedId,
    error,
    setError,
    reload,
  } = useExaminations();
  const { busy, notice, showNotice, runAction } = useExamAction(setError);
  const [entrySubjectId, setEntrySubjectId] = useState("");
  const [tableSubjectId, setTableSubjectId] = useState(null);
  const [studentSearch, setStudentSearch] = useState("");

  const selectedExam = examinations.find(
    (exam) => String(exam.id) === String(selectedId)
  );
  // Teachers only see results once the admin has released them.
  const { result, resultExamId } = useExamResult({
    examId: selectedId,
    releasedAt: selectedExam?.released_at,
    enabled: Boolean(selectedExam?.released_at),
    onError: setError,
  });

  const changeExam = (value) => {
    setSelectedId(value);
    setEntrySubjectId("");
    setTableSubjectId(null);
    setStudentSearch("");
    setError("");
  };

  return (
    <div className="ex-page">
      <header className="ex-header">
        <h1>Examination results</h1>
      </header>

      {error && (
        <div className="ex-alert ex-alert-error" role="alert">{error}</div>
      )}
      {notice && (
        <div className="ex-alert ex-alert-success" role="status">{notice}</div>
      )}

      {selectedExam && (
        <section className="ex-exam-selection">
          <label className="ex-select-label">
            <span>Examination</span>
            <ExamDropdown
              className="ex-select-control"
              label="Examination"
              value={selectedId}
              options={examinations.map((exam) => ({
                value: String(exam.id),
                label: `${exam.title} · ${exam.class_name} · ${exam.term_label}`,
              }))}
              onChange={changeExam}
            />
          </label>
          <div className="ex-exam-meta">
            <span>{selectedExam.class_name}</span>
            <span className="ex-meta-divider" aria-hidden="true" />
            <span>{selectedExam.term_label}</span>
          </div>
        </section>
      )}

      {selectedExam?.subjects.length > 0 && (
        <TeacherMarksEntry
          exam={selectedExam}
          subjectId={entrySubjectId}
          onSubjectChange={setEntrySubjectId}
          busy={busy}
          runAction={runAction}
          showNotice={showNotice}
          onSubmitted={reload}
          onError={setError}
        />
      )}

      {selectedExam?.subjects.length === 0 && (
        <p className="ex-note">
          You are the class teacher for this class, but no subject marks are assigned to you.
        </p>
      )}

      {result && resultExamId === String(selectedId) && (
        <TeacherMarksTable
          subjects={selectedExam?.subjects || []}
          result={result}
          subjectId={tableSubjectId}
          onSubjectChange={setTableSubjectId}
          studentSearch={studentSearch}
          onStudentSearchChange={setStudentSearch}
        />
      )}

      {!selectedExam && !loading && !error && (
        <section className="ex-empty">
          <h2>No examinations yet</h2>
          <p>No examinations have been assigned to your classes.</p>
        </section>
      )}
    </div>
  );
}

export default TeacherResults;
