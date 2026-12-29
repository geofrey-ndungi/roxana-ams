import { useId, useState } from "react";
import { smoothPath } from "../../utils/smoothPath";
import { isMissing, oneDecimal } from "./examAnalytics";
import "./ExamChart.css";

const HEIGHT = 212;
const TOP = 34;
const BOTTOM = 34;
const STEP = 100;

// items: [{ key, label, value, previous }]
export default function ExamLineChart({ title, items, digits = 0, columnWidth = 84 }) {
  const titleId = useId();
  const [active, setActive] = useState(null);

  const hasPrevious = items.some((item) => !isMissing(item.previous));
  const values = items
    .flatMap((item) => [item.value, item.previous])
    .filter((value) => !isMissing(value));
  const spread = Math.max(...values) - Math.min(...values);
  const tickStep = spread > 35 ? 20 : 10;
  let low = Math.floor(Math.min(...values) / tickStep) * tickStep;
  const high = Math.max(Math.ceil(Math.max(...values) / tickStep) * tickStep, 20);
  low = Math.min(low, high - 2 * tickStep);
  const ticks = [];
  for (let tick = high; tick >= low; tick -= tickStep) ticks.push(tick);

  const yOf = (value) =>
    TOP + ((high - value) / (high - low)) * (HEIGHT - TOP - BOTTOM);
  const pathOf = (key) =>
    smoothPath(
      items
        .map((item, index) => ({ x: STEP * (index + 0.5), value: item[key] }))
        .filter((point) => !isMissing(point.value))
        .map((point) => ({ x: point.x, y: yOf(point.value) }))
    );
  const width = STEP * items.length;
  const nowPath = pathOf("value");
  const beforePath = pathOf("previous");
  const picked = hasPrevious && active !== null ? items[active] : null;

  return (
    <section className="ui-card xc-card" aria-labelledby={titleId}>
      <div className="ui-card-head">
        <h2 id={titleId} className="ui-heading">{title}</h2>
        {hasPrevious && (
          <div className="xc-key">
            <span>
              <i className="xc-key-now" />
              This exam
            </span>
            <span>
              <i className="xc-key-before" />
              Previous exam
            </span>
          </div>
        )}
      </div>

      <div className="xc-scroll">
        <div className="xc-chart" style={{ minWidth: 32 + items.length * columnWidth }}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="xc-tick"
              aria-hidden="true"
              style={{ top: yOf(tick) - 8 }}
            >
              {tick}
            </span>
          ))}
          <svg
            viewBox={`0 0 ${width} ${HEIGHT}`}
            preserveAspectRatio="none"
            height={HEIGHT}
            aria-hidden="true"
          >
            {ticks.map((tick) => (
              <path
                key={tick}
                className="xc-grid"
                d={`M0 ${yOf(tick)}H${width}`}
              />
            ))}
            {/* d is also set in CSS so the lines can glide between exams. */}
            {beforePath && (
              <path
                className="xc-line is-previous"
                d={beforePath}
                style={{ d: `path("${beforePath}")` }}
              />
            )}
            <path
              className="xc-line"
              d={nowPath}
              style={{ d: `path("${nowPath}")` }}
            />
          </svg>

          <ul onPointerLeave={() => setActive(null)}>
            {items.map((item, index) => {
              const y = yOf(item.value);
              const beforeY = isMissing(item.previous) ? null : yOf(item.previous);
              // The number sits on the side the previous line isn't.
              const above = beforeY !== null && beforeY > y;
              return (
                <li
                  key={item.key}
                  onPointerEnter={() => setActive(index)}
                >
                  <div className="xc-plot" style={{ height: HEIGHT }}>
                    <span
                      className="xc-point"
                      aria-hidden="true"
                      style={{ transform: `translateY(${y}px)` }}
                    />
                    <b
                      className="xc-value"
                      style={{
                        transform: `translateY(${above ? y - 34 : y + 12}px)`,
                      }}
                    >
                      {Number(item.value).toFixed(digits)}
                    </b>
                    {picked === item && (
                      <div className="xc-tip" aria-hidden="true">
                        <span>
                          This exam <b>{oneDecimal(item.value)}</b>
                        </span>
                        {beforeY !== null && (
                          <span>
                            Previous exam <b>{oneDecimal(item.previous)}</b>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <span className="xc-label">{item.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
