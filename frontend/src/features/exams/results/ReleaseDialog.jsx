import { useTranslation } from "react-i18next";
import Busy from "../../../components/Busy";
import AlertDialog from "../../../components/AlertDialog";
import Switch from "../../../components/Switch";
import { joinNames } from "../../announcements/announcement";
import { examName } from "../examAnalytics";

// Asks before the students of these classes see their marks. exams: one for each class.
function ReleaseDialog({
  exams,
  includeRankings,
  onIncludeRankingsChange,
  error,
  busy,
  onConfirm,
  onClose,
}) {
  const { t } = useTranslation();
  const students = exams.reduce((sum, exam) => sum + exam.student_count, 0);
  // "Grade 7" stays together at the end of a line
  const classes = joinNames(exams.map((exam) => exam.class_name.replace(/ /g, "\u00a0")));
  const name = examName(exams[0].title, exams[0].term_label);

  return (
    <AlertDialog
      title={t("results.askRelease")}
      text={t("results.willSee", { count: students, classes, name })}
      isCareful
      busy={busy}
      left={{ label: t("common.cancel"), onClick: onClose }}
      right={{
        label: (
          <Busy on={busy} text={t("results.releasing")}>
            {t("results.releaseShort")}
          </Busy>
        ),
        onClick: onConfirm,
      }}
      onClose={onClose}
    >
      <div className="alert-option">
        <span aria-hidden="true">{t("results.showPosition")}</span>
        <Switch
          label={t("results.showPosition")}
          checked={includeRankings}
          disabled={busy}
          onChange={onIncludeRankingsChange}
        />
      </div>
      {error && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}
    </AlertDialog>
  );
}

export default ReleaseDialog;
