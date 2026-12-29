import { ChevronRight, Download, Pencil, Trash2 } from "lucide-react";
import AdminResultsBreadcrumb from "./AdminResultsBreadcrumb";
import { formatExamDate, isExamComplete } from "./examHelpers";

// Downloads the classes table of one examination as a CSV file.
const exportGroupCsv = (group) => {
  const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const lines = [
    ["Class", "Students", "Subjects submitted", "Completion", "Results"],
    ...group.exams.map((exam) => [
      exam.class_name,
      exam.student_count,
      `${exam.submitted_count} of ${exam.subject_count}`,
      isExamComplete(exam) ? "Complete" : "Incomplete",
      exam.released_at ? "Released" : "Not released",
    ]),
  ];
  const csv = lines.map((line) => line.map(quote).join(",")).join("\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${group.title} - ${group.term}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

function AdminExamClasses({
  group,
  busy,
  onNavigate,
  onOpenClass,
  onEdit,
  onDelete,
  onRelease,
}) {
  return (
    <>
      <AdminResultsBreadcrumb
        screen="classes"
        selectedGroup={group}
        onNavigate={onNavigate}
      />
      <header className="ex-admin-detail-heading ex-admin-group-heading">
        <div>
          <div className="ex-admin-title-row">
            <h1>{group.title}</h1>
            <span
              className={`ex-admin-status ${
                group.isReleased ? "is-released" : "is-pending"
              }`}
            >
              {group.isReleased ? "Results released" : "Pending"}
            </span>
          </div>
          <p>
            {group.term} · Created {formatExamDate(group.createdAt)}
          </p>
        </div>
        <div className="ex-admin-group-actions">
          <button
            type="button"
            className="ex-admin-pill-button"
            onClick={() => exportGroupCsv(group)}
          >
            <Download size={18} aria-hidden="true" />
            Export
          </button>
          <button
            type="button"
            className="ex-admin-pill-button"
            disabled={busy}
            onClick={() => onEdit(group)}
          >
            <Pencil size={18} aria-hidden="true" />
            Edit exam
          </button>
          <button
            type="button"
            className="ex-admin-pill-button ex-admin-danger-button"
            disabled={busy}
            onClick={() => onDelete(group)}
          >
            <Trash2 size={18} aria-hidden="true" />
            Delete exam
          </button>
          <button
            type="button"
            className="ex-button ex-create-button ex-admin-release-group"
            disabled={
              busy ||
              !group.exams.every(isExamComplete) ||
              group.isReleased
            }
            onClick={onRelease}
          >
            Release results
          </button>
        </div>
      </header>
      <section className="ex-admin-metrics" aria-label="Exam summary">
        <article>
          <strong>{group.exams.length}</strong>
          <span>Classes</span>
        </article>
        <article>
          <strong>
            {group.exams.filter(isExamComplete).length} of {group.exams.length}
          </strong>
          <span>Classes complete</span>
        </article>
        <article>
          <strong>
            {group.exams.filter((exam) => Boolean(exam.released_at)).length}{" "}
            of {group.exams.length}
          </strong>
          <span>Results released</span>
        </article>
      </section>

      <section className="ex-admin-classes-card">
        <div className="ex-admin-card-heading">
          <h2>Classes</h2>
        </div>
        <div className="ex-admin-table-wrap ex-admin-classes-desktop">
          <table className="ex-admin-table ex-admin-classes-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Students</th>
                <th>Subjects submitted</th>
                <th>Completion</th>
                <th>Results</th>
                <th><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {group.exams.map((exam) => {
                const complete = isExamComplete(exam);
                return (
                  <tr key={exam.id}>
                    <td>
                      <button
                        type="button"
                        className="ex-admin-link"
                        onClick={() => onOpenClass(exam)}
                      >
                        {exam.class_name}
                      </button>
                    </td>
                    <td>{exam.student_count}</td>
                    <td>
                      {exam.submitted_count} of {exam.subject_count}
                    </td>
                    <td>
                      <span
                        className={`ex-admin-status ${
                          complete ? "is-released" : "is-pending"
                        }`}
                      >
                        {complete ? "Complete" : "Incomplete"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`ex-admin-status ${
                          exam.released_at
                            ? "is-released"
                            : "is-neutral"
                        }`}
                      >
                        {exam.released_at
                          ? "Released"
                          : "Not released"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="ex-admin-row-chevron"
                        aria-label={`View ${exam.class_name}`}
                        title={`View ${exam.class_name}`}
                        onClick={() => onOpenClass(exam)}
                      >
                        <ChevronRight size={18} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="ex-admin-classes-mobile">
          {group.exams.map((exam) => {
            const complete = isExamComplete(exam);
            return (
              <article
                className="ex-admin-class-card"
                key={exam.id}
              >
                <div className="ex-admin-class-card-heading">
                  <button
                    type="button"
                    className="ex-admin-link"
                    onClick={() => onOpenClass(exam)}
                  >
                    {exam.class_name}
                  </button>
                  <span
                    className={`ex-admin-status ${
                      complete ? "is-released" : "is-pending"
                    }`}
                  >
                    {complete ? "Complete" : "Incomplete"}
                  </span>
                </div>
                <p>
                  {exam.submitted_count} of {exam.subject_count}{" "}
                  subjects submitted · {exam.student_count} students
                </p>
                <div className="ex-admin-class-card-footer">
                  <span
                    className={`ex-admin-status ${
                      exam.released_at
                        ? "is-released"
                        : "is-neutral"
                    }`}
                  >
                    {exam.released_at
                      ? "Results released"
                      : "Not released"}
                  </span>
                  <button
                    type="button"
                    className="ex-admin-row-action"
                    onClick={() => onOpenClass(exam)}
                  >
                    View class
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <div className="ex-admin-navigation-actions">
        <button
          type="button"
          className="ex-admin-pill-button"
          onClick={() => onNavigate("list")}
        >
          Back to exam list
        </button>
      </div>
    </>
  );
}

export default AdminExamClasses;
