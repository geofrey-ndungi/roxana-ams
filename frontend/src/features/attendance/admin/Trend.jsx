import { useState } from "react";
import RateBar from "../../../components/RateBar";
import Segments from "../../../components/Segments";
import { formatDate, formatWeekdayShort } from "../../../utils/format";
import { percent } from "../../dashboard/attendance";

const SPANS = [
  { value: "days", label: "2 weeks" },
  { value: "weeks", label: "Term" },
];

const mondayOf = (iso) => {
  const day = new Date(iso);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
};

// days and weeks: [{ date, rate }], the oldest first. A week has the date of its Monday.
// isStill: the bars are there at once instead of growing
function Trend({ days, weeks, day, isStill, onPick }) {
  const [span, setSpan] = useState(null);
  const shown = span || "days";

  return (
    <section className="aa-trend">
      <header>
        <h2>Attendance trend</h2>
        <Segments
          label="How far back"
          options={SPANS}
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
                    rate === null ? "not marked" : percent(rate)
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
                <span className="ui-hidden">Week of</span>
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
        <p className="ui-soft">No attendance this term</p>
      )}
    </section>
  );
}

export default Trend;
