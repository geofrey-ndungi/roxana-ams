import { useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import AlertDialog from "../../components/AlertDialog";
import Switch from "../../components/Switch";
import { formatDateLong } from "../../utils/format";
import { downloadTranscript } from "../exams/downloadTranscript";

const PROBLEMS = {
  save: "transcript.saveFailed",
  download: "transcript.downloadFailed",
};

// The office can always print it. The student only gets it when they move to
// another school and have cleared with this one.
function TranscriptCard({ student, onChange }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(""); // "", "ask", "saving" or "downloading"
  const [problem, setProblem] = useState("");
  const release = student.transcript;
  const hasResults = student.exams.length > 0;

  const allow = async (isAllowed) => {
    setStep("saving");
    setProblem("");
    const path = `/students/${student.id}/transcript/release/`;
    try {
      const { data } = await (isAllowed ? api.put(path) : api.delete(path));
      onChange(isAllowed ? data : null);
    } catch {
      setProblem("save");
    }
    setStep("");
  };

  const download = async () => {
    setStep("downloading");
    setProblem("");
    try {
      await downloadTranscript(student.id);
    } catch {
      setProblem("download");
    }
    setStep("");
  };

  return (
    <section className="ui-card has-rows">
      <h2 className="ui-heading st-heading">
        {t("transcript.title")}
        {hasResults && (
          <button
            type="button"
            className="ui-link"
            disabled={step === "downloading"}
            onClick={download}
          >
            <Busy on={step === "downloading"} text={t("settings.preparing")}>
              {t("common.download")}
            </Busy>
          </button>
        )}
      </h2>
      {hasResults || release ? (
        <div className="st-allow">
          <div>
            {t("transcript.canDownload")}
            {release && (
              <small>
                {t(
                  release.allowed_by
                    ? "transcript.allowedBy"
                    : "transcript.allowed",
                  {
                    date: formatDateLong(release.allowed_at),
                    name: release.allowed_by,
                  },
                )}
              </small>
            )}
          </div>
          <Switch
            label={t("transcript.canDownloadThe")}
            checked={Boolean(release)}
            disabled={step === "saving"}
            onChange={(isOn) => (isOn ? setStep("ask") : allow(false))}
          />
        </div>
      ) : (
        <p className="ui-empty">{t("students.noResultsReleased")}</p>
      )}
      {problem && (
        <p className="st-problem" role="alert">
          {t(PROBLEMS[problem])}
        </p>
      )}

      {step === "ask" && (
        <AlertDialog
          title={t("transcript.askCleared", { name: student.full_name })}
          text={t("transcript.onlyTransferring")}
          left={{ label: t("common.cancel"), onClick: () => setStep("") }}
          right={{ label: t("transcript.allow"), onClick: () => allow(true) }}
          onClose={() => setStep("")}
        />
      )}
    </section>
  );
}

export default TranscriptCard;
