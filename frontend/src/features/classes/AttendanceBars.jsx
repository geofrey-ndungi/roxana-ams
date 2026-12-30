import { formatDate, formatWeekdayShort } from "../../utils/format";

const FULL = 150; // the height of 100%, in pixels
const TOP = 28; // room for the number above a full bar

// How much of the class came on each day. days: [{ date, rate }]
function AttendanceBars({ days }) {
  return (
    <div className="cp-bars">
      {[100, 50, 0].map((mark) => (
        <div
          key={mark}
          className="cp-bars-line"
          style={{ top: TOP + ((100 - mark) / 100) * FULL }}
          aria-hidden="true"
        >
          <span>{mark}</span>
        </div>
      ))}
      <ul>
        {days.map(({ date, rate }) => (
          <li key={date}>
            <div className="cp-bar">
              <b>{Math.round(rate)}%</b>
              <span style={{ height: (rate / 100) * FULL }} />
            </div>
            <span>{formatWeekdayShort(date)}</span>
            <small>{formatDate(date, "short")}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default AttendanceBars;
