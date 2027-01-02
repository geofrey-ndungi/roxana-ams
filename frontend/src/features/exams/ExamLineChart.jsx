import { useId, useLayoutEffect, useRef, useState } from "react";
import i18next from "i18next";
import { smoothPath } from "../../utils/smoothPath";
import { isMissing, oneDecimal } from "./examAnalytics";
import "./ExamChart.css";

const TOP = 28;
const BOTTOM = 30;
const STEP = 100;

// items: [{ key, label, value, previous }]
// selected: the key of the item to bring out
// label: instead of the title, for a chart without a heading
// names: what the two lines are
export default function ExamLineChart({
  title,
  label,
  items,
  selected,
  names = [i18next.t("exams.thisExam"), i18next.t("analytics.previousExam")],
  height: HEIGHT = 184,
  digits = 0,
  columnWidth = 84,
}) {
  const titleId = useId();
  const [active, setActive] = useState(null);
  const scrollRef = useRef(null);

  // With more exams than fit, the chosen one is in view
  useLayoutEffect(() => {
    const box = scrollRef.current;
    const item = box.querySelector(".is-now");
    if (item) box.scrollLeft = item.offsetLeft + item.offsetWidth * 2 - box.clientWidth;
  }, [selected]);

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
    <section
      className="ex-chart"
      aria-labelledby={title && titleId}
      aria-label={title ? undefined : label}
    >
      {(title || hasPrevious) && (
        <div className="ex-head">
          {title && <h2 id={titleId}>{title}</h2>}
          {hasPrevious && (
            <div className="xc-key">
              <span>
                <i className="xc-key-now" />
                {names[0]}
              </span>
              <span>
                <i className="xc-key-before" />
                {names[1]}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="xc-scroll" ref={scrollRef}>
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
                  className={item.key === selected ? "is-now" : undefined}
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
                        transform: `translateY(${above ? y - 32 : y + 10}px)`,
                      }}
                    >
                      {Number(item.value).toFixed(digits)}
                    </b>
                    {picked === item && (
                      <div className="xc-tip" aria-hidden="true">
                        <span>
                          {names[0]} <b>{oneDecimal(item.value)}</b>
                        </span>
                        {beforeY !== null && (
                          <span>
                            {names[1]} <b>{oneDecimal(item.previous)}</b>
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
