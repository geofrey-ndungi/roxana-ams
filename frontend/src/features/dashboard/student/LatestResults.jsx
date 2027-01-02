import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import RateBar from "../../../components/RateBar";
import {
  levelGroup,
  mark,
  oneDecimal,
  withoutSharedStart,
  withoutTerm,
} from "../../exams/examAnalytics";

// "Term 2 2026" becomes "Term 2"
const termOnly = (label) => label.replace(/\s*\d{4}$/, "");

const needsWork = (level) => ["AE", "BE"].includes(level?.slice(0, 2));

function LatestResults({ results }) {
  const { t } = useTranslation();
  const exams = results?.exams ?? [];
  const names = withoutSharedStart(
    exams.map((exam) => withoutTerm(exam.title, exam.term_label))
  );

  return (
    <section className="sd-section">
      <header>
        <h2>{t("home.latestResults")}</h2>
        {results && (
          <Link className="ui-link" to="/examinations/results">
            {t("common.seeAll")}
          </Link>
        )}
      </header>
      {results ? (
        <div className="sd-results">
          <div>
            <p className="sd-mean">
              <b>{oneDecimal(results.mean)}</b>
              {results.level && (
                <strong className={`is-${levelGroup(results.level)}`}>{results.level}</strong>
              )}
              <span>
                {termOnly(results.term_label)} {names.at(-1)}
              </span>
            </p>
            <dl className="sd-pairs">
              <div>
                <dt>{t("home.best")}</dt>
                <dd>
                  {results.best.name} {mark(results.best.percentage)}
                </dd>
              </div>
              {results.lowest && (
                <div>
                  <dt>{t(needsWork(results.lowest.level) ? "home.needsWork" : "home.lowest")}</dt>
                  <dd>
                    {results.lowest.name} {mark(results.lowest.percentage)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
          <ul className="sd-exams" aria-label={t("home.meansThisYear")}>
            {exams.map((exam, index) => (
              <li key={exam.id}>
                <RateBar
                  rate={exam.mean}
                  index={index}
                  unit=""
                  tone={index === exams.length - 1 ? "strong" : "light"}
                />
                {termOnly(exam.term_label)}
                <small>{names[index]}</small>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="sd-empty">{t("home.noResults")}</p>
      )}
    </section>
  );
}

export default LatestResults;
