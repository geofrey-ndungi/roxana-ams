import { smoothPath } from "../utils/smoothPath";
import "./DayChart.css";

const HEIGHT = 208;
const TOP = 34;
const BOTTOM = 30;
const STEP = 100;

// Three lines: the highest value, a middle one, and a round one below the lowest.
const getTicks = (values, max, unit) => {
  const steps = Math.max(Math.ceil((max - Math.min(...values)) / (2 * unit)), 1);
  const low = Math.max(max - steps * 2 * unit, 0);
  return [max, (max + low) / 2, low];
};

// In a dip the line rises on both sides, so the number goes below the point.
const isDip = (items, index) => {
  const neighbours = [items[index - 1], items[index + 1]].filter(Boolean);
  return (
    neighbours.length > 0 &&
    neighbours.every((item) => item.value > items[index].value)
  );
};

// A line with one point for each day.
// items: [{ key, label, detail, value }]. max: the highest possible value.
// unit: the numbers beside the chart are at least this far apart.
function DayChart({ items, max, unit = 1, format = String }) {
  const ticks = getTicks(
    items.map((item) => item.value),
    max,
    unit
  );
  const span = Math.max(max - ticks[2], 1);
  const yOf = (value) => TOP + ((max - value) / span) * (HEIGHT - TOP - BOTTOM);
  const xOf = (index) => STEP * (index + 0.5);
  const width = STEP * items.length;
  const path = smoothPath(
    items.map((item, index) => ({ x: xOf(index), y: yOf(item.value) }))
  );

  return (
    <div className="day-chart">
      <div className="day-chart-plot" aria-hidden="true">
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} preserveAspectRatio="none">
          {ticks.map((tick) => (
            <path key={tick} className="day-chart-grid" d={`M0 ${yOf(tick)}H${width}`} />
          ))}
          <path className="day-chart-line" d={path} />
        </svg>
        {ticks.map((tick) => (
          <span key={tick} className="day-chart-tick" style={{ top: yOf(tick) - 8 }}>
            {Math.round(tick)}
          </span>
        ))}
        {items.map((item, index) => (
          <b
            key={item.key}
            className={isDip(items, index) ? "is-dip" : undefined}
            style={{ top: yOf(item.value), left: `${(xOf(index) / width) * 100}%` }}
          >
            {format(item.value)}
          </b>
        ))}
      </div>
      <ul>
        {items.map((item) => (
          <li key={item.key}>
            <span className="ui-hidden">{format(item.value)}, </span>
            {item.label}
            {item.detail && <small>{item.detail}</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default DayChart;
