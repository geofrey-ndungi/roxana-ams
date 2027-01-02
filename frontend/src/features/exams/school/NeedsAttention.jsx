import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { EXAM_RESULTS_PATH } from "../results/examHelpers";
import Trend from "../Trend";
import { attentionFor } from "./schoolAnalytics";

const FIRST_ROWS = 3;

// "Grade 7 Mathematics", its teacher and its mean. Pressing it opens it.
export function AreaRow({ cell, onOpen }) {
  return (
    <li>
      <button type="button" className="sa-item" onClick={() => onOpen(cell.key)}>
        <span>
          <b>{cell.name}</b>
          <small>{cell.teacher}</small>
        </span>
        {cell.mean !== null && <strong>{Math.round(cell.mean)}</strong>}
        {cell.change !== null && (
          <em>
            <Trend change={cell.change} />
          </em>
        )}
      </button>
    </li>
  );
}

export function NeedsAttention({ classes, cells, onOpen }) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const { drops, lows, missing } = attentionFor(cells);
  const empty = classes.filter(({ sat }) => sat === 0);
  const waiting = [
    ...empty.map((schoolClass) => (
      <li key={schoolClass.examination}>
        {/* There the admin sees which teachers still have to submit */}
        <Link
          className="sa-item"
          to={`${EXAM_RESULTS_PATH}/${schoolClass.examination}/classes/${schoolClass.examination}`}
        >
          <span>
            <b>{schoolClass.name}</b>
            <small>{t("analytics.allAreas")}</small>
          </span>
        </Link>
      </li>
    )),
    ...missing.map((cell) => <AreaRow key={cell.key} cell={cell} onOpen={onOpen} />),
  ];
  const isLong = waiting.length > FIRST_ROWS + 1;

  return (
    <section className="sa-attention" aria-labelledby="sa-attention-title">
      <h2 id="sa-attention-title">{t("analytics.needsAttention")}</h2>
      {waiting.length > 0 && (
        <>
          <h3>{t("exams.noMarks")}</h3>
          <ul>{isLong && !showAll ? waiting.slice(0, FIRST_ROWS) : waiting}</ul>
          {isLong && (
            <button
              type="button"
              className="ui-link sa-more xa-noprint"
              aria-expanded={showAll}
              onClick={() => setShowAll(!showAll)}
            >
              {showAll
                ? t("analytics.showFewer")
                : t("analytics.showAllThese", { count: waiting.length })}
            </button>
          )}
        </>
      )}
      {drops.length > 0 && (
        <>
          <h3>{t("analytics.biggestDrops")}</h3>
          <ul>
            {drops.map((cell) => (
              <AreaRow key={cell.key} cell={cell} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
      {lows.length > 0 && (
        <>
          <h3>{t("analytics.lowestMeans")}</h3>
          <ul>
            {lows.map((cell) => (
              <AreaRow key={cell.key} cell={cell} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
      {!waiting.length && !drops.length && !lows.length && (
        <p className="ui-soft">{t("analytics.nothingHere")}</p>
      )}
    </section>
  );
}
