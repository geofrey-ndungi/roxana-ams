import { useEffect, useRef, useState } from "react";

const HEIGHT = 236;
const TOP = 12;
const BOTTOM = 10;
const LEFT = 34;

// "Physical Education" -> "PE", "Mathematics" -> "Mat"
const shortName = (name) => {
  const words = name.split(/[\s-]+/).filter((word) => /^[A-Z]/.test(word));
  return words.length > 1 ? words.map((word) => word[0]).join("") : name.slice(0, 3);
};

const linePath = (points) =>
  points
    .filter(Boolean)
    .map((point, index) => `${index ? "L" : "M"}${point.x} ${point.y}`)
    .join(" ");

export default function LearningAreaChart({ subjects }) {
  const plotRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry.contentRect.width))
    );
    observer.observe(plotRef.current);
    return () => observer.disconnect();
  }, []);

  const current = subjects.map((subject) => subject.average_percentage);
  const previous = subjects.map((subject) => subject.previous_average_percentage);
  const hasPrevious = previous.some((value) => value !== null);

  const values = [...current, ...previous.filter((value) => value !== null)];
  const low = Math.max(0, Math.floor((Math.min(...values) - 4) / 10) * 10);
  const high = Math.min(100, Math.ceil((Math.max(...values) + 4) / 10) * 10);
  const tickStep = high - low > 50 ? 20 : 10;
  const ticks = [];
  for (let tick = low; tick <= high; tick += tickStep) ticks.push(tick);

  const step = (width - LEFT) / subjects.length;
  const xOf = (index) => LEFT + step * (index + 0.5);
  const yOf = (value) =>
    TOP + ((high - value) / (high - low)) * (HEIGHT - TOP - BOTTOM);
  const toPoints = (list) =>
    list.map((value, index) =>
      value === null ? null : { x: xOf(index), y: yOf(value) }
    );
  const now = toPoints(current);
  const before = toPoints(previous);
  const nowPath = linePath(now);
  const beforePath = linePath(before);
  // The shaded gap between the two exams.
  const both = now.map((_, index) => index).filter((index) => before[index]);
  const gapPath =
    both.length > 1
      ? `${linePath([
          ...both.map((index) => now[index]),
          ...both.map((index) => before[index]).reverse(),
        ])} Z`
      : "";
  const picked = active !== null && active < subjects.length ? active : null;
  // The tooltip clears both lines, dropping below them when there's no room above.
  const pickedYs = picked === null ? [] : [now[picked], before[picked]].filter(Boolean).map((point) => point.y);
  const tipAbove = Math.min(...pickedYs) > 92;

  return (
    <section className="xa-panel xa-chart" aria-labelledby="xa-chart-title">
      <div className="xa-panel-head">
        <h2 id="xa-chart-title">Learning area performance</h2>
        {hasPrevious && (
          <div className="xa-chart-legend">
            <span>
              <i />
              This exam
            </span>
            <span>
              <i className="is-previous" />
              Previous exam
            </span>
          </div>
        )}
      </div>

      <div
        className="xa-plot"
        ref={plotRef}
        onPointerLeave={() => setActive(null)}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden="true">
            {ticks.map((tick) => (
              <g key={tick}>
                <line className="xa-grid" x1={LEFT} x2={width} y1={yOf(tick)} y2={yOf(tick)} />
                <text className="xa-tick" x={LEFT - 10} y={yOf(tick) + 4}>
                  {tick}
                </text>
              </g>
            ))}
            {picked !== null && (
              <line
                className="xa-guide"
                x1={xOf(picked)}
                x2={xOf(picked)}
                y1={TOP}
                y2={HEIGHT - BOTTOM}
              />
            )}
            {/* d is also set in CSS so the lines can glide between exams. */}
            <g className="xa-lines">
              <path className="xa-gap" d={gapPath} style={{ d: `path("${gapPath}")` }} />
              <path className="xa-line is-previous" d={beforePath} style={{ d: `path("${beforePath}")` }} />
              <path className="xa-line" d={nowPath} style={{ d: `path("${nowPath}")` }} />
              {now.map((point, index) => (
                <circle
                  key={subjects[index].id}
                  className="xa-point"
                  r={index === picked ? 6 : 4.5}
                  style={{ transform: `translate(${point.x}px, ${point.y}px)` }}
                />
              ))}
              {step >= 44 &&
                now.map((point, index) => (
                  <text
                    key={subjects[index].id}
                    className="xa-value"
                    y={before[index] && before[index].y < point.y ? 22 : -13}
                    style={{ transform: `translate(${point.x}px, ${point.y}px)` }}
                  >
                    {current[index].toFixed(1)}
                  </text>
                ))}
            </g>
          </svg>
        )}

        {subjects.map((subject, index) => (
          <button
            key={subject.id}
            type="button"
            className="xa-hit"
            style={{ left: LEFT + step * index, width: step }}
            aria-label={`${subject.name}: ${current[index].toFixed(1)}${
              previous[index] === null
                ? ""
                : `, previous exam ${previous[index].toFixed(1)}`
            }`}
            onPointerEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onBlur={() => setActive(null)}
          />
        ))}

        {picked !== null && (
          <div
            className="xa-tip"
            aria-hidden="true"
            style={{
              left: Math.min(Math.max(xOf(picked), 90), width - 90),
              top: tipAbove ? Math.min(...pickedYs) - 12 : Math.max(...pickedYs) + 12,
              translate: tipAbove ? "-50% -100%" : "-50% 0",
            }}
          >
            <strong>{subjects[picked].name}</strong>
            <span>
              This exam <b>{current[picked].toFixed(1)}</b>
            </span>
            {previous[picked] !== null && (
              <span>
                Previous exam <b>{previous[picked].toFixed(1)}</b>
              </span>
            )}
          </div>
        )}
      </div>

      <div className="xa-chart-labels" aria-hidden="true" style={{ paddingLeft: LEFT }}>
        {subjects.map((subject, index) => (
          <span key={subject.id} className={index === picked ? "is-active" : ""}>
            {step < 84 ? shortName(subject.name) : subject.name}
          </span>
        ))}
      </div>
    </section>
  );
}
