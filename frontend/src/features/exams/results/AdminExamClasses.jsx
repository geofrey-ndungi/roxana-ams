import { ChevronRight } from "lucide-react";
import Breadcrumbs from "../../../components/Breadcrumbs";
import { downloadCsv } from "../../../utils/format";
import { examName } from "../examAnalytics";
import { formatExamDate, isExamComplete } from "./examHelpers";

// Downloads the classes table of one examination as a CSV file.
const exportGroupCsv = (group) =>
  downloadCsv(`${group.title} - ${group.term}.csv`, [
    ["Class", "Students", "Subjects submitted", "Completion", "Results"],
    ...group.exams.map((exam) => [
      exam.class_name,
      exam.student_count,
      `${exam.submitted_count} of ${exam.subject_count}`,
      isExamComplete(exam) ? "Complete" : "Incomplete",
      exam.released_at ? "Released" : "Not released",
    ]),
  ]);

function AdminExamClasses({
  group,
  busy,
  onBack,
  onOpenClass,
  onEdit,
  onDelete,
  onRelease,
}) {
  const canRelease = group.exams.every(isExamComplete) && !group.isReleased;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Examination results", onClick: onBack },
          { label: group.title, current: true },
        ]}
      />
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{examName(group.title, group.term)}</h1>
          <p className="ui-sub">Created {formatExamDate(group.createdAt)}</p>
        </div>
        <div className="ui-actions">
          <button
            type="button"
            className="ui-button is-danger"
            disabled={busy}
            onClick={() => onDelete(group)}
          >
            Delete
          </button>
          <button
            type="button"
            className="ui-button"
            disabled={busy}
            onClick={() => onEdit(group)}
          >
            Edit
          </button>
          <button
            type="button"
            className="ui-button"
            onClick={() => exportGroupCsv(group)}
          >
            Export
          </button>
          {!group.isReleased && (
            <button
              type="button"
              className="ui-button is-primary"
              disabled={busy || !canRelease}
              title={canRelease ? undefined : "Some subjects aren’t submitted yet"}
              onClick={onRelease}
            >
              Release results
            </button>
          )}
        </div>
      </header>

      <section className="ui-card has-rows" aria-label="Classes">
        <div className="ui-table-wrap">
          <table className="ui-table ex-classes has-links">
            <thead>
              <tr>
                <th scope="col">Class</th>
                <th scope="col" className="is-number">
                  Students
                </th>
                <th scope="col">Subjects submitted</th>
                <th scope="col">Results</th>
                <th scope="col">
                  <span className="ui-hidden">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {group.exams.map((exam) => (
                <tr key={exam.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className="ui-open"
                      onClick={() => onOpenClass(exam)}
                    >
                      {exam.class_name}
                    </button>
                  </th>
                  <td className="is-number">{exam.student_count}</td>
                  <td>
                    <span className="ex-progress">
                      <progress
                        value={exam.submitted_count}
                        max={exam.subject_count || 1}
                        aria-hidden="true"
                      />
                      {exam.submitted_count} of {exam.subject_count}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`ui-status ${exam.released_at ? "is-green" : "is-orange"}`}
                    >
                      {exam.released_at ? "Released" : "Not released"}
                    </span>
                  </td>
                  <td className="is-arrow">
                    <ChevronRight size={16} aria-hidden="true" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export default AdminExamClasses;
