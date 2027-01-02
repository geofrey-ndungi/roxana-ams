import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatDayFull } from "../../../utils/format";
import { examName } from "../../exams/examAnalytics";
import { News } from "../Overview";
import LessonsToday from "./LessonsToday";

function ClassesTable({ rows }) {
  const { t } = useTranslation();
  return (
    <section className="ov-classes">
      <h2>{t("nav.classes")}</h2>
      <table className="ov-table cd-classes">
        <thead>
          <tr>
            <th scope="col">{t("common.class")}</th>
            <th scope="col">{t("exams.learningArea")}</th>
            <th scope="col">{t("nav.students")}</th>
            <th scope="col">{t("home.lessonsAWeek")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.class_id}-${row.subject_id}`}>
              <th scope="row">{row.class_name}</th>
              <td>{row.subject_name}</td>
              <td>{row.students}</td>
              <td>
                {row.lessons || <span className="ui-soft">{t("home.noneYet")}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function MarksToEnter({ items }) {
  const { t } = useTranslation();
  return (
    <section className="cd-marks">
      <h2>{t("home.marksToEnter")}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <p>
              <b>
                {item.class_name}, {item.subject_name}
              </b>
              <small>{examName(item.title, item.term_label)}</small>
            </p>
            <Link
              className="ui-link"
              to={`/examinations/results?paper=${item.id}`}
              aria-label={t("home.enterMarksFor", {
                class: item.class_name,
                subject: item.subject_name,
              })}
            >
              {t("home.enterMarks")}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// For someone who teaches subjects without being a class teacher, and for
// someone new who has no lessons yet.
function SubjectTeacherDashboard({ data, onReload }) {
  const { t } = useTranslation();
  const { teaches, marks_to_enter: marks } = data;
  const isNew = teaches.length === 0 && marks.length === 0;

  return (
    <div className="ui-panes ov-page is-loaded">
      <div className="ov-main">
        {isNew ? (
          <div className="ui-message ov-message">
            <h2>{t("printing.noClasses")}</h2>
            <p>{t("home.noClassesNote")}</p>
            <button type="button" className="ui-button is-small" onClick={onReload}>
              {t("common.checkAgain")}
            </button>
          </div>
        ) : (
          <>
            <header className="ov-head">
              <div>
                <h1>{data.full_name}</h1>
                <p className="ui-soft">{formatDayFull(data.today)}</p>
              </div>
            </header>
            {marks.length > 0 && <MarksToEnter items={marks} />}
            {teaches.length > 0 && <ClassesTable rows={teaches} />}
          </>
        )}
      </div>
      <aside className="ov-side" aria-label={t("dates.today")}>
        {data.news && <News items={data.news} />}
        <LessonsToday />
      </aside>
    </div>
  );
}

export default SubjectTeacherDashboard;
