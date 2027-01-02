import { useTranslation } from "react-i18next";
import Avatar from "../../../components/Avatar";
import Dialog from "../../../components/Dialog";
import { isMissing, mark } from "../examAnalytics";
import ExamLineChart from "../ExamLineChart";
import Trend from "../Trend";
import { timeline } from "./timeline";

// One student, in the learning areas this teacher has with them
function StudentSheet({ student, paper, others, data, onClose }) {
  const { t } = useTranslation();
  const rows = [paper, ...others].map((item) => ({
    ...item.students.find(({ id }) => id === student.id),
    key: item.key,
    name: item.subject_name,
  }));
  const hasChange = rows.some(({ change }) => !isMissing(change));
  const items = timeline(data.sittings, student.trend, paper.trend);

  return (
    <Dialog bare size="sheet" className="ta-sheet" title={student.name} onClose={onClose}>
      <header className="sheet-head">
        <span />
        <h2>{paper.class_name}</h2>
        <button type="button" className="ui-link" onClick={onClose}>
          {t("settings.done")}
        </button>
      </header>
      <div className="ta-sheet-body">
        <div className="ta-who">
          <Avatar name={student.name} photo={student.photo} />
          <h3>{student.name}</h3>
        </div>
        <table className="sheet-group">
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.name}</th>
                <td>
                  {isMissing(row.mark) ? (
                    <span className="xa-soft">{t("exams.absent")}</span>
                  ) : (
                    <b>{mark(row.mark)}</b>
                  )}
                </td>
                <td className={`is-${row.level}`}>{row.grade}</td>
                {hasChange && (
                  <td>{!isMissing(row.change) && <Trend change={row.change} />}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {items.length > 1 && (
          <div className="sheet-group ta-sheet-chart">
            <ExamLineChart
              label={t("analytics.inEachExam", { name: paper.subject_name })}
              names={[paper.subject_name, t("analytics.classMean")]}
              items={items}
              selected={data.current}
              height={170}
              columnWidth={64}
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}

export default StudentSheet;
