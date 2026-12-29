import StudentExamAnalytics from "../StudentExamAnalytics";
import useExaminations from "./useExaminations";
import useExamResult from "./useExamResult";

function StudentResults({ user }) {
  const { examinations, loading, selectedId, setSelectedId, error, setError } =
    useExaminations();
  const { result, resultExamId } = useExamResult({
    examId: selectedId,
    onError: setError,
  });

  return (
    <StudentExamAnalytics
      user={user}
      examinations={examinations}
      selectedId={selectedId}
      result={result}
      resultExamId={resultExamId}
      loading={loading}
      error={error}
      onExamChange={(value) => {
        setSelectedId(value);
        setError("");
      }}
    />
  );
}

export default StudentResults;
