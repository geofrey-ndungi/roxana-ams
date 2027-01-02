import { useState } from "react";
import api from "../../api/axios";
import AlertDialog from "../../components/AlertDialog";
import Switch from "../../components/Switch";
import { formatDate } from "../../utils/format";
import { downloadTranscript } from "../exams/downloadTranscript";

const PROBLEMS = {
  save: "Couldn’t save that. Try again.",
  download: "Couldn’t download it. Try again.",
};

// The office can always print it. The student only gets it when they move to
// another school and have cleared with this one.
function TranscriptCard({ student, onChange }) {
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
        Transcript
        {hasResults && (
          <button
            type="button"
            className="ui-link"
            disabled={step === "downloading"}
            onClick={download}
          >
            {step === "downloading" ? "Preparing" : "Download"}
          </button>
        )}
      </h2>
      {hasResults || release ? (
        <div className="st-allow">
          <div>
            Student can download it
            {release && (
              <small>
                Allowed on {formatDate(release.allowed_at)}{" "}
                {release.allowed_at.slice(0, 4)}
                {release.allowed_by && ` by ${release.allowed_by}`}
              </small>
            )}
          </div>
          <Switch
            label="Student can download the transcript"
            checked={Boolean(release)}
            disabled={step === "saving"}
            onChange={(isOn) => (isOn ? setStep("ask") : allow(false))}
          />
        </div>
      ) : (
        <p className="ui-empty">No results released yet.</p>
      )}
      {problem && (
        <p className="st-problem" role="alert">
          {PROBLEMS[problem]}
        </p>
      )}

      {step === "ask" && (
        <AlertDialog
          title={`Has ${student.full_name} cleared with the school?`}
          text="Only allow this for a student who is transferring."
          left={{ label: "Cancel", onClick: () => setStep("") }}
          right={{ label: "Allow", onClick: () => allow(true) }}
          onClose={() => setStep("")}
        />
      )}
    </section>
  );
}

export default TranscriptCard;
