import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Segments from "../../../components/Segments";
import { isMissing, oneDecimal } from "../examAnalytics";
import { changeOf, changeWords, classPage, FROM_SCHOOL, signed } from "./schoolAnalytics";

// From how many marks down a learning area gets a colour
const SMALL_DROP = -3;
const BIG_DROP = -5;

const KEYS = {
  mean: [
    ["is-AE", "exams.levels.AE"],
    ["is-BE", "exams.levels.BE"],
  ],
  change: [
    ["is-AE", "analytics.downSmall"],
    ["is-BE", "analytics.downBig"],
  ],
};

const toneOf = (cell, isMean) => {
  if (isMean) return ["AE", "BE"].includes(cell.level) ? `is-${cell.level}` : "";
  if (cell.change === null || cell.change > SMALL_DROP) return "";
  return cell.change <= BIG_DROP ? "is-BE" : "is-AE";
};

// Every learning area in every class. Pressing one opens it.
function AreasByClass({ data, cells, hasPrevious, onOpen }) {
  const { t } = useTranslation();
  const [show, setShow] = useState("mean");
  const isMean = show === "mean" || !hasPrevious;
  const { classes, subjects, sittings, current } = data;
  const byKey = new Map(cells.map((cell) => [cell.key, cell]));

  const number = (now, before, digits = 0) => {
    if (isMissing(now)) return "–";
    if (isMean) return now.toFixed(digits);
    const change = changeOf(now, before, digits);
    return change === null ? "–" : signed(change, digits);
  };

  const cellFor = (schoolClass, subject) => {
    const cell = byKey.get(`${schoolClass.examination}-${subject.id}`);
    // This class doesn't have it
    if (!cell) return <span className="xa-soft">–</span>;
    let says = t("analytics.noMarksSmall");
    if (cell.mean !== null) {
      says = t("analytics.meanSmall", { mean: Math.round(cell.mean) });
      if (cell.change !== null) says += `, ${changeWords(cell.change).toLowerCase()}`;
    }
    return (
      <button
        type="button"
        className={cell.mean === null ? "is-none" : toneOf(cell, isMean)}
        aria-label={`${cell.name}, ${says}`}
        onClick={() => onOpen(cell.key)}
      >
        {cell.mean === null ? t("analytics.noMarks") : number(cell.mean, cell.previous)}
      </button>
    );
  };

  return (
    <section className="sa-areas" aria-labelledby="sa-areas-title">
      <div className="ex-head">
        <h2 id="sa-areas-title">{t("analytics.areasByClass")}</h2>
        <div className="sa-tools">
          <div className="sa-key">
            {KEYS[isMean ? "mean" : "change"].map(([tone, label]) => (
              <span key={tone} className={tone}>
                {t(label)}
              </span>
            ))}
          </div>
          {hasPrevious && (
            <Segments
              className="xa-noprint"
              label={t("printing.show")}
              value={show}
              onChange={setShow}
              options={[
                { value: "mean", label: t("analytics.mean") },
                { value: "change", label: t("analytics.change") },
              ]}
            />
          )}
        </div>
      </div>
      <div
        className="ui-table-wrap"
        tabIndex={0}
        role="region"
        aria-labelledby="sa-areas-title"
      >
        <table className="ui-table sa-marks" style={{ "--classes": classes.length }}>
          <thead>
            <tr>
              <th scope="col">{t("exams.learningArea")}</th>
              {classes.map((schoolClass) => (
                <th key={schoolClass.examination} scope="col">
                  <Link
                    className="ui-link"
                    to={classPage(schoolClass.examination)}
                    state={FROM_SCHOOL}
                  >
                    {schoolClass.name}
                  </Link>
                </th>
              ))}
              <th scope="col">{t("home.school")}</th>
            </tr>
          </thead>
          {/* Another key, so the numbers fade in when they change */}
          <tbody key={show} className="ui-enter">
            {subjects.map((subject) => (
              <tr key={subject.id}>
                <th scope="row">{subject.name}</th>
                {classes.map((schoolClass) => (
                  <td key={schoolClass.examination}>{cellFor(schoolClass, subject)}</td>
                ))}
                <td className="sa-number">{number(subject.mean, subject.previous)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t("analytics.classMean")}</th>
              {classes.map(({ examination, mean, previous }) => (
                <td key={examination}>{number(mean, previous, 1)}</td>
              ))}
              <td>
                {isMean
                  ? oneDecimal(sittings[current].mean)
                  : number(sittings[current].mean, sittings[current - 1].mean, 1)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

export default AreasByClass;
