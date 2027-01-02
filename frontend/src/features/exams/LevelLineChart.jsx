import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { smoothPath } from "../../utils/smoothPath";
import { isMissing, oneDecimal } from "./examAnalytics";
import "./ExamChart.css";

const BOTTOM = 12;
const STEP = 100;
const TIP_ROW = 19;
const PLAIN_LINES = [80, 60, 40, 20, 0];

// Starts and ends on a level, and always covers the class average so the
// scale stays put when that line is switched on.
function scaleFor(values, levels, toTop) {
  const starts = levels.length
    ? levels.map((level) => level.minimum)
    : PLAIN_LINES;
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const high = toTop
    ? 100
    : Math.min(
        ...starts.filter((start) => start > highest && start >= 30),
        100
      );
  const levelStart = Math.max(...starts.filter((start) => start <= lowest));
  const low = Math.max(
    0,
    Math.min(high - 30, Math.max(levelStart, Math.floor(lowest / 10) * 10))
  );
  return { low, high };
}

// items: [{ key, label, detail, value, previous, average }]
export default function LevelLineChart({
  title,
  items,
  levels,
  height,
  columnWidth = 100,
  showAverage,
  onToggleAverage,
  showValues = false,
  toTop = false,
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const [active, setActive] = useState(null);

  const hasPrevious = items.some((item) => !isMissing(item.previous));
  const hasAverage = items.some((item) => !isMissing(item.average));
  const { low, high } = scaleFor(
    items
      .flatMap((item) => [item.value, item.previous, item.average])
      .filter((value) => !isMissing(value)),
    levels,
    toTop
  );

  const top = showValues ? 34 : 14;
  const yOf = (value) =>
    top + ((high - value) / (high - low)) * (height - top - BOTTOM);
  const pathOf = (key) =>
    smoothPath(
      items
        .map((item, index) => ({ x: STEP * (index + 0.5), value: item[key] }))
        .filter((point) => !isMissing(point.value))
        .map((point) => ({ x: point.x, y: yOf(point.value) }))
    );
  const bands = levels
    .map((level, index) => ({
      grade: level.grade,
      from: Math.max(level.minimum, low),
      to: Math.min(levels[index - 1]?.minimum ?? 100, high),
    }))
    .filter((band) => band.to > band.from);
  // Without levels the lines are marked with plain marks instead.
  const plainLines = levels.length
    ? []
    : [100, ...PLAIN_LINES].filter((line) => line >= low && line <= high);
  const lines = [
    ...new Set([low, high, ...bands.map((band) => band.from), ...plainLines]),
  ];
  const width = STEP * items.length;
  const paths = {
    average: pathOf("average"),
    previous: pathOf("previous"),
    value: pathOf("value"),
  };

  const rowsFor = (item) =>
    [
      [t(hasPrevious ? "exams.thisExam" : "exams.myMean"), item.value],
      [t("exams.lastExam"), item.previous],
      showAverage && [t("exams.classAverage"), item.average],
    ].filter((row) => row && !isMissing(row[1]));

  return (
    <section className="xc-card" aria-labelledby={titleId}>
      <div className="xc-head">
        <h2 id={titleId}>{title}</h2>
        <div className="xc-key">
          {hasPrevious && (
            <>
              <span>
                <i className="xc-key-now" />
                {t("exams.thisExam")}
              </span>
              <span>
                <i className="xc-key-before" />
                {t("exams.lastExam")}
              </span>
            </>
          )}
          {hasAverage && onToggleAverage && (
            <label className="ui-check xc-toggle">
              <input type="checkbox" checked={showAverage} onChange={onToggleAverage} />
              {t("exams.showClassAverage")}
              <i className="xc-key-average" />
            </label>
          )}
          {hasAverage && !onToggleAverage && showAverage && (
            <span>
              <i className="xc-key-average" />
              {t("exams.classAverage")}
            </span>
          )}
        </div>
      </div>

      <div className="xc-scroll">
        <div
          className="xc-chart has-levels"
          style={{ minWidth: 48 + items.length * columnWidth }}
        >
          {bands.map((band) => {
            const bandTop = yOf(band.to);
            const bandHeight = yOf(band.from) - bandTop;
            return (
              bandHeight >= 16 && (
                <span
                  key={band.grade}
                  className="xc-tick"
                  aria-hidden="true"
                  style={{ top: bandTop + bandHeight / 2 - 9 }}
                >
                  {band.grade}
                </span>
              )
            );
          })}
          {plainLines.map((line) => (
            <span
              key={line}
              className="xc-tick"
              aria-hidden="true"
              style={{ top: yOf(line) - 9 }}
            >
              {line}
            </span>
          ))}
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            height={height}
            aria-hidden="true"
          >
            {lines.map((line) => (
              <path key={line} className="xc-grid" d={`M0 ${yOf(line)}H${width}`} />
            ))}
            {/* d is also set in CSS so the lines can glide between exams. */}
            {paths.average && (
              <path
                className={`xc-average ${showAverage ? "is-shown" : ""}`}
                d={paths.average}
                style={{ d: `path("${paths.average}")` }}
              />
            )}
            {paths.previous && (
              <path
                className="xc-line is-previous"
                d={paths.previous}
                style={{ d: `path("${paths.previous}")` }}
              />
            )}
            <path
              className="xc-line"
              d={paths.value}
              style={{ d: `path("${paths.value}")` }}
            />
          </svg>

          <ul onPointerLeave={() => setActive(null)}>
            {items.map((item, index) => {
              const y = yOf(item.value);
              const rows = rowsFor(item);
              const tipHeight = rows.length * TIP_ROW + 12;
              return (
                <li key={item.key} onPointerEnter={() => setActive(index)}>
                  <div className="xc-plot" style={{ height }}>
                    <span
                      className="xc-point"
                      aria-hidden="true"
                      style={{ transform: `translateY(${y}px)` }}
                    />
                    {showValues && (
                      <b
                        className="xc-value"
                        aria-hidden="true"
                        style={{ transform: `translateY(${y - 34}px)` }}
                      >
                        {Math.round(item.value)}
                      </b>
                    )}
                    {active === index && (
                      <div
                        className="xc-tip"
                        aria-hidden="true"
                        style={{
                          top:
                            y + 14 + tipHeight <= height
                              ? y + 14
                              : y - tipHeight - (showValues ? 40 : 14),
                        }}
                      >
                        {rows.map(([name, value]) => (
                          <span key={name}>
                            {name} <b>{oneDecimal(value)}</b>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span
                    className={`xc-label ${item.detail ? "has-detail" : ""}`}
                  >
                    {item.label}
                    {item.detail && <span>{item.detail}</span>}
                  </span>
                  <span className="ui-hidden">
                    {rows
                      .map(([name, value]) => `${name} ${oneDecimal(value)}`)
                      .join(", ")}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
