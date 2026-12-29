import { useEffect, useState } from "react";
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
          onError(errorMessage(requestError, "Couldn't load examination results."));
        }
      });
    return () => {
      active = false;
    };
  }, [examId, releasedAt, enabled, onError]);

  return { result, resultExamId };
}

export default useExamResult;
