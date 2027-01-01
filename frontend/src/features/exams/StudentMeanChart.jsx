import { smoothPath } from "../../utils/smoothPath";
import { oneDecimal } from "./examAnalytics";
import "./ExamChart.css";

const HEIGHT = 230;
const TOP = 24;
const PLOT = 176;
const STEP = 100;

// For when the whole name doesn't fit under its point
const SHORT_NAMES = { Checkpoint: "Check" };

// One student's mean in each exam of the year. Pressing a point opens that exam.
function StudentMeanChart({ exams, selectedId, canOpen, onSelect }) {
  const means = exams.map((exam) => exam.mean);
  let low = Math.floor(Math.min(...means) / 10) * 10;
  let high = Math.max(Math.ceil(Math.max(...means) / 10) * 10, 20);
  if (high - low < 20) low = high - 20;

  const yOf = (value) => TOP + ((high - value) / (high - low)) * PLOT;
  const width = STEP * exams.length;
  const path = smoothPath(
    exams.map((exam, index) => ({ x: STEP * (index + 0.5), y: yOf(exam.mean) }))
  );
  const lines = [high, (high + low) / 2, low];

  // "Term 1 2026" once under all of its exams
  const terms = [];
  exams.forEach(({ term_label: label }) => {
    const last = terms.at(-1);
    if (last?.label === label) last.count += 1;
    else terms.push({ label, count: 1 });
  });

  return (
    <div className="xm-scroll">
      <div className="xm-chart" style={{ "--count": exams.length }}>
        <div className="xm-plot" style={{ height: HEIGHT }}>
          {lines.map((line) => (
            <span
              key={line}
              className="xm-line"
              aria-hidden="true"
              style={{ top: yOf(line) }}
            >
              <span>{line}</span>
            </span>
          ))}
          <svg
            viewBox={`0 0 ${width} ${HEIGHT}`}
            preserveAspectRatio="none"
            height={HEIGHT}
            aria-hidden="true"
          >
            <path d={path} />
          </svg>
          {exams.map((exam, index) => {
            const y = yOf(exam.mean);
            const isSelected = String(exam.id) === selectedId;
            return (
              <button
                key={exam.id}
                type="button"
                className="xm-point"
                aria-label={`${exam.name}, ${exam.term_label}: ${oneDecimal(exam.mean)}`}
                aria-pressed={isSelected}
                disabled={!canOpen(exam.id)}
                style={{ left: `${((index + 0.5) / exams.length) * 100}%`, top: y }}
                onClick={() => !isSelected && onSelect(exam.id)}
              >
                <i />
                {/* Near the top there is no room above the point */}
                <span className={y < 46 ? "is-below" : undefined}>
                  {oneDecimal(exam.mean)}
                </span>
              </button>
            );
          })}
        </div>
        <div className="xm-names" aria-hidden="true">
          {exams.map((exam) => (
            <span key={exam.id} title={exam.name}>
              <span className="xm-full">{exam.name}</span>
              <span className="xm-short">{SHORT_NAMES[exam.name] ?? exam.name}</span>
            </span>
          ))}
          {terms.map((term) => (
            <span
              key={term.label}
              className="xm-term"
              style={{ gridColumn: `span ${term.count}` }}
            >
              {term.label.replace(/\s*\d{4}$/, "")}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default StudentMeanChart;
