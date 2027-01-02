import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { isMissing, LEVEL_NAMES, oneDecimal } from "../examAnalytics";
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
  const { sittings, current, levels } = data;
  const mean = sittings[current].mean;
  const before = sittings[current - 1];
  const change = before ? changeOf(mean, before.mean, 1) : null;
  return (
    <section className="sa-mean" aria-labelledby="sa-mean-title">
      <h2 id="sa-mean-title">School mean</h2>
      <p className="sa-big">
        <b>{oneDecimal(mean)}</b>
        {change !== null && (
          <>
            <Trend change={change} digits={1} size={22} />
            <span className="sa-from">from {sittingName(before)}</span>
          </>
        )}
      </p>
      <p className="ui-soft">
        {data.sat} of {data.student_count} students sat it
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
              <dt>{LEVEL_NAMES[level]}</dt>
              <dd className={`is-${level}`}>{count}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Classes({ classes, hasPrevious }) {
  return (
    <section aria-labelledby="sa-classes-title">
      <div className="ex-head">
        <h2 id="sa-classes-title">Classes</h2>
      </div>
      <div className="ui-table-wrap">
        <table className="ui-table has-links sa-classes">
          <thead>
            <tr>
              <th scope="col">Class</th>
              <th scope="col">Class teacher</th>
              <th scope="col">Sat it</th>
              <th scope="col">Mean</th>
              {hasPrevious && <th scope="col">Change</th>}
              <th scope="col">Attendance</th>
              <th scope="col">
                <LevelNames />
              </th>
              <th aria-label="Open" />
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
                    {row.teacher || "No class teacher"}
                  </td>
                  <td>
                    {row.sat} of {row.student_count}
                  </td>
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
                      <span className="xa-soft">No marks yet</span>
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
          title="School mean over time"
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
