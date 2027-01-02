import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Dialog from "../../../components/Dialog";
import ExamLineChart from "../ExamLineChart";
import { LevelBar } from "../LevelBar";
import Trend from "../Trend";
import {
  chartItems,
  classPage,
  FROM_SCHOOL,
  sittingName,
} from "./schoolAnalytics";

// One learning area of one class
function AreaSheet({ cell, sittings, current, onClose }) {
  const { t } = useTranslation();
  const { schoolClass, change } = cell;
  const before = sittings[current - 1];
  const items = chartItems(sittings, cell.trend).map((item) => ({
    ...item,
    label: (
      <>
        {item.name}
        <span>{item.term}</span>
      </>
    ),
  }));

  return (
    <Dialog bare size="sheet" className="sa-sheet" title={cell.name} onClose={onClose}>
      <header className="sheet-head">
        <span />
        <h2>{cell.name}</h2>
        <button type="button" className="ui-link" onClick={onClose}>
          {t("settings.done")}
        </button>
      </header>
      <div className="sa-sheet-body">
        <dl className="sheet-group">
          <div className="sheet-row">
            <dt>{t("common.teacher")}</dt>
            <dd>{cell.teacher}</dd>
          </div>
          <div className="sheet-row">
            <dt>{t("analytics.mean")}</dt>
            <dd>{cell.mean === null ? t("exams.noMarks") : <b>{Math.round(cell.mean)}</b>}</dd>
          </div>
          {change !== null && (
            <div className="sheet-row">
              <dt>{t("analytics.change")}</dt>
              <dd>
                <Trend change={change} />{" "}
                <span className="xa-soft">
                  {t("analytics.fromExam", { exam: sittingName(before) })}
                </span>
              </dd>
            </div>
          )}
        </dl>
        {cell.mean !== null && <LevelBar counts={cell.levels} />}
        {items.length > 1 && (
          <div className="sheet-group sa-sheet-chart">
            <ExamLineChart
              label={t("analytics.meanInEach")}
              items={items}
              selected={current}
              columnWidth={64}
            />
          </div>
        )}
        <Link
          className="ui-button is-primary"
          to={classPage(schoolClass.examination)}
          state={FROM_SCHOOL}
        >
          {t("common.openThat", { name: schoolClass.name })}
        </Link>
      </div>
    </Dialog>
  );
}

export default AreaSheet;
