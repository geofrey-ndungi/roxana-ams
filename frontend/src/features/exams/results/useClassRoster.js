import { useEffect, useState } from "react";
import i18next from "i18next";
import api from "../../../api/axios";
import { errorMessage } from "./examHelpers";

// Loads the students of the class an examination is for. Pass no exam to wait.
function useClassRoster(exam, onError) {
  const [students, setStudents] = useState([]);
  const [rosterExamId, setRosterExamId] = useState("");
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
          onError(errorMessage(requestError, i18next.t("results.rosterFailed")));
        }
      });
    return () => {
      active = false;
    };
  }, [examId, subjects, onError]);

  // The last class stays until the next one has arrived
  const rosterReady = rosterExamId === String(examId);
  return { roster: rosterReady ? students : [], rosterReady };
}

export default useClassRoster;
