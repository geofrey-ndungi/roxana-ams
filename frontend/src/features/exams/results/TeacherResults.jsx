import { useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import CustomDropdown from "../../../components/CustomDropdown";
import PageSkeleton from "../../../components/PageSkeleton";
import { examName } from "../examAnalytics";
import Rankings from "./Rankings";
import TeacherMarksEntry from "./TeacherMarksEntry";
import TeacherMarksTable from "./TeacherMarksTable";
import useExamAction from "./useExamAction";
import useExaminations from "./useExaminations";
import useExamResult from "./useExamResult";

function TeacherResults() {
  // The dashboard opens the exam and the subject that wait for marks
  const { examId } = useParams();
  const { state } = useLocation();
  const {
    examinations,
    loading,
    selectedId,
    setSelectedId,
    error,
    setError,
    reload,
  } = useExaminations(examId);
  const { busy, notice, showNotice, runAction } = useExamAction(setError);
  const [entrySubjectId, setEntrySubjectId] = useState(state?.subject ?? "");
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
    <div className="ui-page">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">Examination results</h1>
          {selectedExam && <p className="ui-sub">{selectedExam.class_name}</p>}
        </div>
        {selectedExam && (
          <CustomDropdown
            className="ex-picker"
            label="Examination"
            value={selectedId}
            options={examinations.map((exam) => ({
              value: String(exam.id),
              label: `${examName(exam.title, exam.term_label)}, ${exam.class_name}`,
            }))}
            onChange={changeExam}
          />
        )}
      </header>

      {error && (
        <p className="ui-notice is-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="ui-notice" role="status">
          {notice}
        </p>
      )}

      {!selectedExam && loading && (
        <PageSkeleton label="Loading examinations" hasTitle={false} cards={[160, 480]} />
      )}
      {!selectedExam && !loading && !error && (
        <div className="ui-message">
          <h2>No examinations yet</h2>
        </div>
      )}

      {selectedExam && (
        <div className="ui-stack">
          {selectedExam.subjects.length > 0 ? (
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
          ) : (
            <section className="ui-card">
              <p>You don’t teach a subject in {selectedExam.class_name}.</p>
            </section>
          )}

          {result && resultExamId === String(selectedId) && (
            <>
              <TeacherMarksTable
                subjects={selectedExam.subjects}
                result={result}
                subjectId={tableSubjectId}
                onSubjectChange={setTableSubjectId}
                studentSearch={studentSearch}
                onStudentSearchChange={setStudentSearch}
              />
              <Rankings rankings={result.rankings || []} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default TeacherResults;
