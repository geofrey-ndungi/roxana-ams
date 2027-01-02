import { ChevronRight } from "lucide-react";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import Breadcrumbs from "../../../components/Breadcrumbs";
import { downloadCsv } from "../../../utils/format";
import { examName } from "../examAnalytics";
import { formatExamDate, isExamComplete } from "./examHelpers";

// Downloads the classes table of one examination as a CSV file.
const exportGroupCsv = (group) =>
  downloadCsv(`${group.title} - ${group.term}.csv`, [
    [
      i18next.t("common.class"),
      i18next.t("nav.students"),
      i18next.t("results.subjectsSubmitted"),
      i18next.t("results.completion"),
      i18next.t("nav.results"),
    ],
    ...group.exams.map((exam) => [
      exam.class_name,
      exam.student_count,
      i18next.t("common.outOf", { done: exam.submitted_count, of: exam.subject_count }),
      isExamComplete(exam)
        ? i18next.t("results.complete")
        : i18next.t("results.incomplete"),
      exam.released_at ? i18next.t("results.released") : i18next.t("results.notReleased"),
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
  const { t } = useTranslation();
  const canRelease = group.exams.every(isExamComplete) && !group.isReleased;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("search.examResults"), onClick: onBack },
          { label: group.title, current: true },
        ]}
      />
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{examName(group.title, group.term)}</h1>
          <p className="ui-sub">
            {t("results.created", { date: formatExamDate(group.createdAt) })}
          </p>
        </div>
        <div className="ui-actions">
          <button
            type="button"
            className="ui-button is-danger"
            disabled={busy}
            onClick={() => onDelete(group)}
          >
            {t("common.delete")}
          </button>
          <button
            type="button"
            className="ui-button"
            disabled={busy}
            onClick={() => onEdit(group)}
          >
            {t("common.edit")}
          </button>
          <button
            type="button"
            className="ui-button"
            onClick={() => exportGroupCsv(group)}
          >
            {t("common.export")}
          </button>
          {!group.isReleased && (
            <button
              type="button"
              className="ui-button is-primary"
              disabled={busy || !canRelease}
              title={canRelease ? undefined : t("results.notAllSubmitted")}
              onClick={onRelease}
            >
              {t("results.release")}
            </button>
          )}
        </div>
      </header>

      <section className="ui-card has-rows" aria-label={t("nav.classes")}>
        <div className="ui-table-wrap">
          <table className="ui-table ex-classes has-links">
            <thead>
              <tr>
                <th scope="col">{t("common.class")}</th>
                <th scope="col" className="is-number">
                  {t("nav.students")}
                </th>
                <th scope="col">{t("results.subjectsSubmitted")}</th>
                <th scope="col">{t("nav.results")}</th>
                <th scope="col">
                  <span className="ui-hidden">{t("common.open")}</span>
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
                      {t("common.outOf", {
                        done: exam.submitted_count,
                        of: exam.subject_count,
                      })}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`ui-status ${exam.released_at ? "is-green" : "is-orange"}`}
                    >
                      {exam.released_at
                        ? t("results.released")
                        : t("results.notReleased")}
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
