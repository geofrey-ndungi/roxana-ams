import { useEffect, useRef } from "react";
import { ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import Busy from "../../components/Busy";
import "../announcements/Announcements.css";
import "./ExamPanes.css";

// The parts that the teacher's results and report cards have in common: a list on
// the left and the open one on the right, like Announcements.

export function BackToList({ onBack }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="ui-link an-back" onClick={onBack}>
      <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
      {t("common.all")}
    </button>
  );
}

// takesFocus: on a phone the list is gone now, so the focus comes along
export function PaneTitle({ takesFocus, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (takesFocus) ref.current.focus({ preventScroll: true });
  }, [takesFocus]);
  return (
    <h2 ref={ref} tabIndex={-1}>
      {children}
    </h2>
  );
}

// "Saved", or a way to try again. Nothing before the first change.
export function SaveState({ autosave }) {
  const { t } = useTranslation();
  const { state, problem, flush } = autosave;
  const reason = problem?.response?.data?.detail;
  return (
    <span className="xp-state" role="status" key={state}>
      {state === "saving" && <Busy on text={t("common.saving")} />}
      {state === "saved" && t("common.saved")}
      {state === "failed" && (
        <>
          <span className="ui-error">
            {typeof reason === "string" ? reason : t("common.notSaved")}
          </span>
          <button type="button" className="ui-link" onClick={flush}>
            {t("common.tryAgain")}
          </button>
        </>
      )}
    </span>
  );
}

// The sheet of paper from the drawing, in thin lines
export function EmptyPane({ title }) {
  return (
    <div className="an-none">
      <svg
        width="72"
        height="72"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 3h8l4 4v14H6zM9 12h6M9 16h6" />
      </svg>
      <h2>{title}</h2>
    </div>
  );
}

export function PaneProblem({ title, onRetry }) {
  const { t } = useTranslation();
  return (
    <div className="an-none" role="alert">
      <h2>{title}</h2>
      <button type="button" className="ui-button is-small" onClick={onRetry}>
        {t("common.tryAgain")}
      </button>
    </div>
  );
}

export function RowBones({ count = 8 }) {
  return Array.from({ length: count }, (_, index) => (
    <span className="ui-bone xp-row-bone" key={index} />
  ));
}

export function PanesSkeleton({ label, showsList = true, showsPane = true }) {
  return (
    <div className="ui-panes an-page" role="status" aria-label={label}>
      {showsList && (
        <div className="an-list">
          <div className="an-head">
            <span className="ui-bone" style={{ width: 170, height: 22 }} />
          </div>
          <div className="an-scroll">
            <span className="ui-bone" style={{ height: 36, marginBottom: 10 }} />
            {[72, 54, 64, 48].map((width) => (
              <div className="an-row-bones" key={width}>
                <span className="ui-bone" style={{ width: `${width}%` }} />
                <span className="ui-bone" style={{ width: "40%" }} />
              </div>
            ))}
          </div>
        </div>
      )}
      {showsPane && (
        <div className="an-reader">
          <div className="an-head" />
          <div className="an-scroll xp-scroll">
            <div className="xp-pad">
              <span className="ui-bone" style={{ width: 220, height: 26 }} />
              <RowBones />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
