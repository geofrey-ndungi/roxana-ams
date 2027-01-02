import AlertDialog from "../../../components/AlertDialog";
import Switch from "../../../components/Switch";
import { plural } from "../../../utils/format";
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
  const students = exams.reduce((sum, exam) => sum + exam.student_count, 0);
  // "Grade 7" stays together at the end of a line
  const classes = joinNames(exams.map((exam) => exam.class_name.replace(/ /g, "\u00a0")));
  const name = examName(exams[0].title, exams[0].term_label);

  return (
    <AlertDialog
      title="Release results?"
      text={`${plural(students, "student")} in ${classes} will see their marks for ${name}.`}
      isCareful
      busy={busy}
      left={{ label: "Cancel", onClick: onClose }}
      right={{ label: busy ? "Releasing" : "Release", onClick: onConfirm }}
      onClose={onClose}
    >
      <div className="alert-option">
        <span aria-hidden="true">Show their position</span>
        <Switch
          label="Show their position"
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
