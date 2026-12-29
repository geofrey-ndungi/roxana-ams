import "./AttendanceRing.css";

const RADIUS = 64;
const LENGTH = 2 * Math.PI * RADIUS;
const GAP = 3;

const PARTS = [
  { key: "PRESENT", label: "Present", color: "var(--green)" },
  { key: "LATE", label: "Late", color: "var(--orange)" },
  { key: "EXCUSED", label: "Excused", color: "var(--cyan)" },
  { key: "ABSENT", label: "Absent", color: "var(--red)" },
];

// counts: { PRESENT, LATE, EXCUSED, ABSENT }. "total" is the whole ring, so
// anything not counted yet stays grey. "value" and "caption" go in the middle.
function AttendanceRing({ counts, total, value, caption }) {
  const segments = PARTS.map((part, index) => ({
    ...part,
    size: counts[part.key],
    start: PARTS.slice(0, index).reduce((sum, { key }) => sum + counts[key], 0),
  })).filter((part) => part.size > 0);

  return (
    <div className="attendance-ring">
      <div className="attendance-ring-dial">
        <svg viewBox="0 0 160 160" aria-hidden="true">
          <circle cx="80" cy="80" r={RADIUS} />
          {segments.map(({ key, color, size, start }) => {
            const length = (size / total) * LENGTH;
            const drawn = segments.length > 1 ? Math.max(length - GAP, 2) : length;
            return (
              <circle
                key={key}
                cx="80"
                cy="80"
                r={RADIUS}
                style={{
                  stroke: color,
                  strokeDasharray: `${drawn} ${LENGTH}`,
                  strokeDashoffset: (-start / total) * LENGTH,
                }}
              />
            );
          })}
        </svg>
        <p>
          <b className={String(value).length > 3 ? "is-long" : undefined}>{value}</b>
          {caption}
        </p>
      </div>
      <dl>
        {PARTS.map(({ key, label, color }) => (
          <div key={key}>
            <dt>
              <span className="ui-dot" style={{ "--dot": color }} />
              {label}
            </dt>
            <dd>{counts[key]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default AttendanceRing;
