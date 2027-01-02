import { useEffect, useState } from "react";
import i18next from "i18next";
import api from "../../../api/axios";
import { errorMessage } from "./examHelpers";

// Loads the results of one examination, and again once it gets released.
// `resultExamId` tells which examination `result` belongs to, because the
// previous one stays until the next has arrived.
function useExamResult({ examId, releasedAt, enabled = true, onError }) {
  const [result, setResult] = useState(null);
  const [resultExamId, setResultExamId] = useState("");

  useEffect(() => {
    if (!examId || !enabled) return;

    let active = true;
    api
      .get("/examination-results/", { params: { examination: examId } })
      .then((response) => {
        if (!active) return;
        setResult(response.data);
        setResultExamId(String(examId));
      })
      .catch((requestError) => {
        if (active) {
          onError(errorMessage(requestError, i18next.t("exams.resultsFailed")));
        }
      });
    return () => {
      active = false;
    };
  }, [examId, releasedAt, enabled, onError]);

  return { result, resultExamId };
}

export default useExamResult;
