import { useTranslation } from "react-i18next";
import { layOut } from "./yearDates";

// The months of a year with its terms under them.
// isSmall: a thin one without words, for the sheet. isBad: which terms are red.
function TermStrip({ year, terms, today, isSmall = false, isBad }) {
  const { t } = useTranslation();
  const strip = layOut(year, terms, today);
  if (!strip) return null;

  return (
    <div className={`ay-strip ${isSmall ? "is-small" : ""}`} aria-hidden={isSmall}>
      <div className="ay-months" aria-hidden="true">
        {strip.months.map((month) => (
          <span key={month.style.left} style={month.style}>
            {month.name}
          </span>
        ))}
      </div>
      <ul className="ay-lane">
        {strip.terms.map(({ name, index, dates, length, state, style }) => (
          <li
            key={name}
            className={`ay-term ${state} ${isBad?.(index) ? "is-bad" : ""}`}
            style={style}
          >
            {!isSmall && (
              <>
                <b>{name}</b>
                <span>{dates}</span>
                <span>{length}</span>
              </>
            )}
          </li>
        ))}
        {!isSmall &&
          strip.holidays.map(({ length, style }) => (
            <li key={style.left} className="ay-holiday" style={style}>
              <span>{t("years.holiday")}</span>
              <span>{length}</span>
            </li>
          ))}
        {strip.today && (
          <li className="ay-today" aria-hidden="true" style={{ left: strip.today }} />
        )}
      </ul>
    </div>
  );
}

export default TermStrip;
