import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { isMissing, levelName, oneDecimal } from "../examAnalytics";
import ExamLineChart from "../ExamLineChart";
import { LevelBar, LevelNames } from "../LevelBar";
import Trend from "../Trend";
import AreaSheet from "./AreaSheet";
import AreasByClass from "./AreasByClass";
import { NeedsAttention } from "./NeedsAttention";
import SchoolExtras from "./SchoolExtras";
import {
  cellsOf,
  changeOf,
  chartItems,
  classPage,
  FROM_SCHOOL,
  sittingName,
} from "./schoolAnalytics";

function SchoolMean({ data }) {
  const { t } = useTranslation();
  const { sittings, current, levels } = data;
  const mean = sittings[current].mean;
  const before = sittings[current - 1];
  const change = before ? changeOf(mean, before.mean, 1) : null;
  return (
    <section className="sa-mean" aria-labelledby="sa-mean-title">
      <h2 id="sa-mean-title">{t("analytics.schoolMean")}</h2>
      <p className="sa-big">
        <b>{oneDecimal(mean)}</b>
        {change !== null && (
          <>
            <Trend change={change} digits={1} size={22} />
            <span className="sa-from">
              {t("analytics.fromExam", { exam: sittingName(before) })}
            </span>
          </>
        )}
      </p>
      <p className="ui-soft">
        {t("analytics.satIt", { sat: data.sat, of: data.student_count })}
      </p>
      <div className="sa-levels">
        <div className="sa-bar" aria-hidden="true">
          {Object.entries(levels).map(
            ([level, count]) =>
              count > 0 && (
                <span key={level} className={`is-${level}`} style={{ flexGrow: count }} />
              )
          )}
        </div>
        <dl className="ex-level-names">
          {Object.entries(levels).map(([level, count]) => (
            <div key={level}>
              <dt>{levelName(level)}</dt>
              <dd className={`is-${level}`}>{count}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Classes({ classes, hasPrevious }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="sa-classes-title">
      <div className="ex-head">
        <h2 id="sa-classes-title">{t("nav.classes")}</h2>
      </div>
      <div className="ui-table-wrap">
        <table className="ui-table has-links sa-classes">
          <thead>
            <tr>
              <th scope="col">{t("common.class")}</th>
              <th scope="col">{t("account.classTeacherPlain")}</th>
              <th scope="col">{t("analytics.satItHead")}</th>
              <th scope="col">{t("analytics.mean")}</th>
              {hasPrevious && <th scope="col">{t("analytics.change")}</th>}
              <th scope="col">{t("nav.attendance")}</th>
              <th scope="col">
                <LevelNames />
              </th>
              <th aria-label={t("common.open")} />
            </tr>
          </thead>
          <tbody>
            {classes.map((row) => {
              const change =
                isMissing(row.mean) || isMissing(row.previous)
                  ? null
                  : changeOf(row.mean, row.previous, 1);
              return (
                <tr key={row.examination}>
                  <th scope="row">
                    <Link to={classPage(row.examination)} state={FROM_SCHOOL}>
                      {row.name}
                    </Link>
                  </th>
                  <td className={row.teacher ? undefined : "xa-soft"}>
                    {row.teacher || t("analytics.noClassTeacher")}
                  </td>
                  <td>{t("common.outOf", { done: row.sat, of: row.student_count })}</td>
                  <td className="sa-number">
                    {isMissing(row.mean) ? "–" : oneDecimal(row.mean)}
                  </td>
                  {hasPrevious && (
                    <td>
                      {change === null ? "–" : <Trend change={change} digits={1} />}
                    </td>
                  )}
                  <td>
                    {isMissing(row.attendance) ? "–" : `${Math.round(row.attendance)}%`}
                  </td>
                  <td>
                    {row.sat > 0 ? (
                      <LevelBar counts={row.levels} />
                    ) : (
                      <span className="xa-soft">{t("exams.noMarks")}</span>
                    )}
                  </td>
                  <td className="is-arrow">
                    <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SchoolReport({ data, isStale }) {
  const { t } = useTranslation();
  const [openKey, setOpenKey] = useState(null);
  const cells = useMemo(() => cellsOf(data), [data]);
  const open = cells.find(({ key }) => key === openKey);
  const { sittings, current } = data;
  const before = sittings[current - 1];

  const items = chartItems(
    sittings,
    sittings.map(({ mean }) => mean)
  ).map((item) => ({
    ...item,
    label: (
      <>
        {item.name}
        <span>{item.term}</span>
      </>
    ),
  }));

  return (
    <div className={`ex-content ${isStale ? "is-stale" : ""}`} aria-busy={isStale}>
      <div className="ex-row sa-row">
        <SchoolMean data={data} />
        <ExamLineChart
          title={t("analytics.schoolMeanOverTime")}
          items={items}
          selected={current}
          digits={1}
        />
      </div>

      <div className="ex-row sa-row">
        <AreasByClass
          data={data}
          cells={cells}
          hasPrevious={Boolean(before)}
          onOpen={setOpenKey}
        />
        <NeedsAttention classes={data.classes} cells={cells} onOpen={setOpenKey} />
      </div>

      <Classes classes={data.classes} hasPrevious={Boolean(before)} />
      <SchoolExtras data={data} cells={cells} onOpen={setOpenKey} />

      {open && (
        <AreaSheet
          cell={open}
          sittings={sittings}
          current={current}
          onClose={() => setOpenKey(null)}
        />
      )}
    </div>
  );
}

export default SchoolReport;
