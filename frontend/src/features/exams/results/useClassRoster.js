import { useCallback, useEffect, useState } from "react";
import api from "../../../api/axios";
import { errorMessage } from "./examHelpers";

// Loads the students of the class an examination is for. Pass no exam to wait.
function useClassRoster(exam, onError) {
  const [students, setStudents] = useState([]);
  const [rosterExamId, setRosterExamId] = useState("");
  const [loading, setLoading] = useState(false);
  const examId = exam?.id;
  const subjects = exam?.subjects;

  useEffect(() => {
    if (!subjects?.length) return;

    let active = true;
    // Every subject has the same students, so the first one is enough.
    api
      .get(`/examination-subjects/${subjects[0].id}/marks/`)
      .then((response) => {
        if (!active) return;
        setStudents(response.data.students);
        setRosterExamId(String(examId));
      })
      .catch((requestError) => {
        if (active) {
          onError(errorMessage(requestError, "Couldn't load the class roster."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [examId, subjects, onError]);

  // Clears the last class before another one is opened.
  const resetRoster = useCallback((nextExam) => {
    setStudents([]);
    setRosterExamId("");
    setLoading(Boolean(nextExam.subjects.length));
  }, []);

  return {
    roster: rosterExamId === String(examId) ? students : [],
    rosterLoading: loading,
    resetRoster,
  };
}

export default useClassRoster;
