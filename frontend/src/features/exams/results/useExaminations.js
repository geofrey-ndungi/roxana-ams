import { useCallback, useEffect, useState } from "react";
import i18next from "i18next";
import api from "../../../api/axios";
import { errorMessage } from "./examHelpers";

const loadError = (error) => errorMessage(error, i18next.t("exams.loadFailed"));

// Loads the examinations the signed-in user can see, and keeps one selected.
function useExaminations() {
  const [examinations, setExaminations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");

  const showExaminations = useCallback((data) => {
    setExaminations(data);
    setSelectedId((current) =>
      data.some((exam) => String(exam.id) === String(current))
        ? current
        : String(data[0]?.id || "")
    );
  }, []);

  const reload = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const response = await api.get("/examinations/");
      showExaminations(response.data);
    } catch (requestError) {
      setError(loadError(requestError));
    } finally {
      setLoading(false);
    }
  }, [showExaminations]);

  useEffect(() => {
    let active = true;
    api
      .get("/examinations/")
      .then((response) => {
        if (active) showExaminations(response.data);
      })
      .catch((requestError) => {
        if (active) setError(loadError(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showExaminations]);

  return {
    examinations,
    loading,
    selectedId,
    setSelectedId,
    error,
    setError,
    reload,
  };
}

export default useExaminations;
