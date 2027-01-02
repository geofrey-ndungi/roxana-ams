import { levelName } from "./examAnalytics";

const LEVELS = ["BE", "AE", "ME", "EE"];

// The names over a column of bars, in the same order
export function LevelNames() {
  return (
    <div className="ex-level-names">
      {LEVELS.map((level) => (
        <span key={level} className={`is-${level}`}>
          {levelName(level)}
        </span>
      ))}
    </div>
  );
}

// How many students are at each level, as one bar. counts: { BE: 2, AE: 5 ... }
export function LevelBar({ counts }) {
  return (
    <div className="ex-levels">
      {LEVELS.filter((level) => counts[level] > 0).map((level) => (
        <span
          key={level}
          className={`is-${level}`}
          style={{ flexGrow: counts[level] }}
          role="img"
          aria-label={`${levelName(level)} ${counts[level]}`}
          title={levelName(level)}
        >
          {counts[level]}
        </span>
      ))}
    </div>
  );
}
