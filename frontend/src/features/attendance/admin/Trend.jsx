import { useState } from "react";
import { useTranslation } from "react-i18next";
import RateBar from "../../../components/RateBar";
import Segments from "../../../components/Segments";
import { formatDate, formatWeekdayShort } from "../../../utils/format";
import { percent } from "../../dashboard/attendance";
import { withWords } from "../../../i18n/words";

const SPANS = [
  { value: "days", label: "attendance.twoWeeks" },
  { value: "weeks", label: "attendance.term" },
];

const mondayOf = (iso) => {
  const day = new Date(iso);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
};

// days and weeks: [{ date, rate }], the oldest first. A week has the date of its Monday.
// isStill: the bars are there at once instead of growing
function Trend({ days, weeks, day, isStill, onPick }) {
  const { t } = useTranslation();
  const [span, setSpan] = useState(null);
  const shown = span || "days";

  return (
    <section className="aa-trend">
      <header>
        <h2>{t("attendance.trend")}</h2>
        <Segments
          label={t("attendance.howFarBack")}
          options={withWords(SPANS)}
          value={shown}
          onChange={setSpan}
        />
      </header>
      <ul key={shown} className={isStill && !span ? "is-still" : undefined}>
        {shown === "days"
          ? days.map(({ date, rate }, index) => (
              <li key={date}>
                <button
                  type="button"
                  aria-pressed={date === day}
                  aria-label={`${formatWeekdayShort(date)} ${formatDate(date)}, ${
                    rate === null
                      ? t("attendance.notMarkedSmall")
                      : percent(rate)
                  }`}
                  onClick={() => onPick(date)}
                >
                  <RateBar rate={rate} index={index} tone={date === day ? "strong" : "light"} />
                  <span className="aa-date">
                    <span>{formatWeekdayShort(date)}</span> <span>{Number(date.slice(-2))}</span>
                  </span>
                </button>
              </li>
            ))
          : weeks.map(({ date, rate }, index) => (
              <li
                key={date}
                className={date === mondayOf(day) ? "is-now" : undefined}
              >
                <span className="ui-hidden">{t("attendance.weekOf")}</span>
                <RateBar
                  rate={rate}
                  index={index}
                  tone={date === mondayOf(day) ? "strong" : "light"}
                />
                <span className="aa-date">
                  <span>{Number(date.slice(-2))}</span>{" "}
                  <span>{formatDate(date, "short").split(" ")[1]}</span>
                </span>
              </li>
            ))}
      </ul>
      {shown === "weeks" && weeks.length === 0 && (
        <p className="ui-soft">{t("home.noAttendance")}</p>
      )}
    </section>
  );
}

export default Trend;
