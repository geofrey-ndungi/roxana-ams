import { useState } from "react";
import "./LineChart.css";

const W = 642;
const H = 410;
const TOP = 14;
const BOTTOM = 46;
const LEFT = 72;

// Where each CBC level begins, in percent.
const ZONES = [
  { code: "EE", from: 80, to: 100 },
  { code: "ME", from: 60, to: 80 },
  { code: "AE", from: 50, to: 60 },
  { code: "BE", from: 0, to: 50 },
];

const format = (value) =>
  Number.isFinite(value) ? value.toFixed(1) : "—";

const clip = (text, max) =>
  text && text.length > max ? `${text.slice(0, max - 1)}…` : text || "";

// Smooth curve that never overshoots the data.
const smoothPath = (points) => {
  const n = points.length;
  if (n < 2) return "";
  const slope = points
    .slice(1)
    .map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    return slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  });
  slope.forEach((s, i) => {
    if (s === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      return;
    }
    const size = Math.hypot(tangent[i] / s, tangent[i + 1] / s);
    if (size > 3) {
      tangent[i] *= 3 / size;
      tangent[i + 1] *= 3 / size;
    }
  });
  return slope.reduce((d, _, i) => {
    const a = points[i];
    const b = points[i + 1];
    const dx = (b.x - a.x) / 3;
    return `${d} C${a.x + dx} ${a.y + tangent[i] * dx} ${b.x - dx} ${b.y - tangent[i + 1] * dx} ${b.x} ${b.y}`;
  }, `M${points[0].x} ${points[0].y}`);
};

export default function LineChart({
  id,
  title,
  youName,
  you,
  compare,
  labels,
  titles,
  ariaLabel,
  endLabels = false, // name the lines at their ends instead of a legend
}) {
  const [picked, setPicked] = useState(null);
  const count = you.length;
  const active = picked !== null && picked < count ? picked : null;

  const all = compare ? [...you, ...compare] : you;
  const low = Math.max(0, Math.min(40, Math.floor((Math.min(...all) - 5) / 10) * 10));
  const high = Math.max(...all) > 90 ? 100 : 95;
  const yOf = (v) => TOP + ((high - v) / (high - low)) * (H - TOP - BOTTOM);
  const right = endLabels ? 70 : 48;
  const step = count > 1 ? (W - LEFT - right) / (count - 1) : W - LEFT - right;
  const xOf = (i) => (count > 1 ? LEFT + i * step : W / 2);
  const baseY = yOf(low);

  const toPoints = (values) => values.map((v, i) => ({ x: xOf(i), y: yOf(v) }));
  const mine = toPoints(you);
  const theirs = compare ? toPoints(compare) : null;

  // Keep the two end labels from sitting on top of each other.
  const last = count - 1;
  const myY = mine[last].y + 4;
  let theirY = theirs ? theirs[last].y + 4 : 0;
  if (theirs && Math.abs(theirY - myY) < 14) {
    theirY = myY + (theirY > myY ? 14 : -14);
  }

  const tipLeft =
    active === null ? 50 : Math.min(Math.max((xOf(active) / W) * 100, 20), 80);

  return (
    <section className="sea-card sea-chart-card" aria-labelledby={`sea-${id}-title`}>
      <h2 className="sea-chart-title" id={`sea-${id}-title`}>{title}</h2>

      {/* Stays in place when empty, so both plots line up. */}
      <div className="sea-legend">
        {!endLabels && (
          <>
            <span>
              <i className="is-student" aria-hidden="true" />
              {youName}
            </span>
            {compare && (
              <span>
                <i className="is-average" aria-hidden="true" />
                Class average
              </span>
            )}
          </>
        )}
      </div>

      <div className="sea-chart-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="group"
          aria-label={ariaLabel}
          onMouseLeave={() => setPicked(null)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setPicked(null);
          }}
        >
          {ZONES.map((zone) => {
            const from = Math.max(zone.from, low);
            const to = Math.min(zone.to, high);
            if (from >= to) return null;
            const top = yOf(to);
            const height = yOf(from) - top;
            return (
              <g key={zone.code}>
                {zone.code === "AE" && (
                  <rect className="sea-band" x="0" y={top} width={W} height={height} />
                )}
                <line className="sea-rule" x1="0" x2={W} y1={top + height} y2={top + height} />
                {height > 22 && (
                  <text className="sea-level" x="4" y={top + 18}>{zone.code}</text>
                )}
              </g>
            );
          })}

          {active !== null && (
            <line className="sea-guide" x1={xOf(active)} x2={xOf(active)} y1={TOP} y2={baseY} />
          )}

          {theirs && <path className="sea-line is-average" d={smoothPath(theirs)} />}
          <path className="sea-line is-student" d={smoothPath(mine)} />

          {mine.map((p, i) => (
            <circle key={i} className="sea-dot is-student" cx={p.x} cy={p.y} r={i === active ? 6 : 4} />
          ))}
          {theirs && active !== null && (
            <circle className="sea-dot-active is-average" cx={theirs[active].x} cy={theirs[active].y} r="4" />
          )}

          {endLabels && (
            <>
              <text className="sea-end is-student" x={mine[last].x + 12} y={myY}>
                {clip(youName, 8)}
              </text>
              {theirs && (
                <text className="sea-end" x={theirs[last].x + 12} y={theirY}>Class</text>
              )}
            </>
          )}

          {labels.map(([first, second], i) => (
            <g
              key={i}
              className={`sea-xlabel ${i === active ? "is-active" : ""}`}
              style={{ fontSize: count > 8 ? 10 : 12 }}
            >
              <text x={xOf(i)} y={H - 16} textAnchor="middle">{first}</text>
              <text className="is-second" x={xOf(i)} y={H - 2} textAnchor="middle">{second}</text>
            </g>
          ))}

          {mine.map((p, i) => (
            <rect
              key={i}
              className="sea-hit"
              x={p.x - step / 2}
              y="0"
              width={step}
              height={H}
              role="button"
              tabIndex={0}
              aria-label={`${titles[i]}: ${youName} ${format(you[i])}${compare ? `, class average ${format(compare[i])}` : ""}`}
              onMouseEnter={() => setPicked(i)}
              onFocus={() => setPicked(i)}
              onClick={() => setPicked(i)}
            />
          ))}
        </svg>

        {active !== null && (
          <div className="sea-tip" style={{ left: `${tipLeft}%` }} role="tooltip" aria-live="polite">
            <p className="sea-tip-title">{titles[active]}</p>
            <p className="sea-tip-row">
              <span><i className="is-student" aria-hidden="true" />{youName}</span>
              <b>{format(you[active])}</b>
            </p>
            {compare && (
              <p className="sea-tip-row">
                <span><i className="is-average" aria-hidden="true" />Class average</span>
                <b>{format(compare[active])}</b>
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}